import {ImageData, LabelName, TagConfig, TagName} from '../../../store/labels/types';
import {LabelsSelector} from '../../../store/selectors/LabelsSelector';
import {COCOCategory, COCOImage, COCOMeasurementConfigInput, COCOObject, COCOTagGroup} from '../../../data/labels/COCO';
import { v4 as uuidv4 } from 'uuid';
import {ArrayUtil, PartitionResult} from '../../../utils/ArrayUtil';
import {ImageDataUtil} from '../../../utils/ImageDataUtil';
import {LabelUtil} from '../../../utils/LabelUtil';
import {
    COCOAnnotationDeserializationError,
    COCOAnnotationFileCountError,
    COCOAnnotationReadingError,
    COCOFormatValidationError
} from './COCOErrors';
import {LabelType} from '../../../data/enums/LabelType';
import {AnnotationImporter, ImportResult} from '../AnnotationImporter';
import {COCOUtils} from './COCOUtils';
import {Settings} from "../../../settings/Settings";
import {TagUtil} from '../../../utils/TagUtil';
import {
    MeasurementFunctionByName,
    isMeasurementFunctionId,
    parseKeypointName
} from '../../../data/measurements/MeasurementFunctionData';

export type FileNameCOCOIdMap = {[ fileName: string]: number; }
export type LabelNameMap = { [labelCOCOId: number]: LabelName; }
export type ImageDataMap = { [imageCOCOId: number]: ImageData; }

export class COCOImporter extends AnnotationImporter {
    public static requiredKeys = ['images', 'annotations', 'categories']

    public import(
        filesData: File[],
        onSuccess: (
            imagesData: ImageData[],
            labelNames: LabelName[],
            measurementFunctionByName?: MeasurementFunctionByName,
            tagConfig?: TagConfig,
        ) => any,
        onFailure: (error?:Error) => any
    ): void {
        if (filesData.length > 1) {
            onFailure(new COCOAnnotationFileCountError());
        }

        const reader = new FileReader();
        reader.readAsText(filesData[0]);
        reader.onloadend = (evt: any) => {
            try {
                const inputImagesData: ImageData[] = LabelsSelector.getImagesData();
                const annotations = COCOImporter.deserialize(evt.target.result)
                const {
                    imagesData,
                    labelNames,
                    measurementFunctionByName,
                    tagConfig
                } = this.applyLabels(inputImagesData, annotations);
                onSuccess(imagesData, labelNames, measurementFunctionByName, tagConfig);
            } catch (error) {
                onFailure(error as Error);
            }
        };
        reader.onerror = () => onFailure(new COCOAnnotationReadingError());
    }

    public static deserialize(text: string): COCOObject {
        try {
            return JSON.parse(text) as COCOObject
        } catch (error) {
            throw new COCOAnnotationDeserializationError()
        }
    }

    public applyLabels(imageData: ImageData[], annotationsObject: COCOObject): ImportResult {
        COCOImporter.validateCocoFormat(annotationsObject);
        const {images, categories, annotations} = annotationsObject;
        const labelNameMap: LabelNameMap = COCOImporter.mapCOCOCategories(categories);
        const measurementFunctionByName = COCOImporter.mapMeasurementConfig(
            annotationsObject.meas_config,
            labelNameMap,
        );
        // The imported file replaces the tags of every image, the same way it replaces their annotations.
        const cleanImageData: ImageData[] = imageData.map((item: ImageData) => ({
            ...ImageDataUtil.cleanAnnotations(item),
            tags: []
        }));
        const imageDataPartition: PartitionResult<ImageData> = COCOImporter.partitionImageData(cleanImageData, images);
        const imageDataMap: ImageDataMap = COCOImporter.mapImageData(imageDataPartition.pass, images);
        const tagConfig: TagConfig = COCOImporter.mapTagConfig(
            images,
            imageDataMap,
            annotationsObject.tag_names,
            annotationsObject.tag_groups
        );

        for (const annotation of annotations) {
            if (!imageDataMap[annotation.image_id] || annotation.iscrowd === 1)
                continue

            if (this.labelType.includes(LabelType.RECT)) {
                imageDataMap[annotation.image_id].labelRects.push(LabelUtil.createLabelRect(
                    labelNameMap[annotation.category_id].id,
                    COCOUtils.bbox2rect(annotation.bbox)
                ))
            }

            if (this.labelType.includes(LabelType.POLYGON)) {
                const polygons = COCOUtils.segmentation2vertices(annotation.segmentation);
                for (const polygon of polygons) {
                    imageDataMap[annotation.image_id].labelPolygons.push(LabelUtil.createLabelPolygon(
                        labelNameMap[annotation.category_id].id, polygon
                    ))
                }
            }
        }

        const resultImageData = Object.values(imageDataMap).concat(imageDataPartition.fail);

        return {
            imagesData: ImageDataUtil.arrange(resultImageData, imageData.map((item: ImageData) => item.id)),
            labelNames: Object.values(labelNameMap),
            measurementFunctionByName,
            tagConfig
        }
    }

    // Sets the tags of every loaded image the file describes and returns the project tag config. The
    // tag list keeps the order of tag_names, followed by any tag only found in a group or on an image
    // (e.g. in a file merged by a script that does not know about tag_names). Like the label names,
    // the tags get the colors of the label palette in their order.
    protected static mapTagConfig(
        images: COCOImage[],
        imageDataMap: ImageDataMap,
        tagNames: unknown,
        tagGroups: unknown
    ): TagConfig {
        const imagesTags: string[][] = images
            .filter((image: COCOImage) => !!imageDataMap[image.id])
            .map((image: COCOImage) => {
                const tags: string[] = TagUtil.normalizeTagNames(image.tags);
                imageDataMap[image.id].tags = tags;
                return tags;
            });

        const groupNames: string[] = [];
        const groupNameByTagName = new Map<string, string>();
        (Array.isArray(tagGroups) ? tagGroups : [])
            .filter((tagGroup: unknown) => !!tagGroup && typeof tagGroup === 'object')
            .forEach((tagGroup: COCOTagGroup) => {
                const [groupName] = TagUtil.normalizeTagNames([tagGroup.name]);
                if (!groupName) {
                    return;
                }
                if (!groupNames.includes(groupName)) {
                    groupNames.push(groupName);
                }
                // A tag listed in several groups stays in the first one
                TagUtil.normalizeTagNames(tagGroup.tags)
                    .filter((tagName: string) => !groupNameByTagName.has(tagName))
                    .forEach((tagName: string) => groupNameByTagName.set(tagName, groupName));
            });

        const tags: TagName[] = TagUtil
            .mergeTagNames(
                TagUtil.normalizeTagNames(tagNames),
                Array.from(groupNameByTagName.keys()),
                ...imagesTags
            )
            .map((tagName: string) => ({
                name: tagName,
                color: null,
                groupName: groupNameByTagName.get(tagName)
            }));
        const tagConfig: TagConfig = TagUtil.createTagConfig(tags, groupNames);

        return {
            ...tagConfig,
            tags: tagConfig.tags.map((tag: TagName, index: number) => ({
                ...tag,
                color: ArrayUtil.getByInfiniteIndex(Settings.LABEL_COLORS_PALETTE, index)
            }))
        };
    }

    protected static mapMeasurementConfig(
        measConfig: COCOMeasurementConfigInput | undefined,
        labelNameMap: LabelNameMap,
    ): MeasurementFunctionByName {
        if (!measConfig) {
            return {};
        }

        return Object.entries(measConfig).reduce(
            (measurementFunctionByName: MeasurementFunctionByName, [functionId, keypointIds]) => {
                if (!isMeasurementFunctionId(functionId) || !Array.isArray(keypointIds)) {
                    return measurementFunctionByName;
                }

                // Both [1, 2, 3, 4] and [[1, 2, 3, 4], [24, 25, 26, 27]] are accepted
                const flatKeypointIds: unknown[] = (keypointIds as unknown[]).flat();
                flatKeypointIds.forEach((keypointId) => {
                    if (typeof keypointId !== 'number') {
                        return;
                    }
                    const labelName = labelNameMap[keypointId]?.name;
                    const parsedKeypointName = labelName
                        ? parseKeypointName(labelName)
                        : null;

                    if (parsedKeypointName) {
                        measurementFunctionByName[parsedKeypointName.measurementName] = functionId;
                    }
                });

                return measurementFunctionByName;
            },
            {},
        );
    }

    protected static partitionImageData(items: ImageData[], images: COCOImage[]): PartitionResult<ImageData> {
        const imageNames: string[] = images.map((item: COCOImage) => item.file_name);
        const imageDict = Object.fromEntries(images.map(x => [x.file_name, x]));

        const predicate = (item: ImageData) => imageNames.includes(item.fileData.name);
        items = items.map((item: ImageData) => {
            if (imageNames.includes(item.fileData.name)) {
                item.imgHeight = imageDict[item.fileData.name].height;
                item.imgWidth = imageDict[item.fileData.name].width;
            }
            return item;
        });
        return ArrayUtil.partition<ImageData>(items, predicate);
    }

    protected static mapCOCOCategories(categories: COCOCategory[]): LabelNameMap {
        return categories.reduce((acc: LabelNameMap, category : COCOCategory, index: number) => {
            acc[category.id] = {
                id: uuidv4(),
                name: category.name,
                color: ArrayUtil.getByInfiniteIndex(Settings.LABEL_COLORS_PALETTE, index)
            }
            return acc
        }, {});
    }

    protected static mapImageData(items: ImageData[], images: COCOImage[]): ImageDataMap {
        const fileNameCOCOIdMap: FileNameCOCOIdMap = images.reduce((acc: FileNameCOCOIdMap, image: COCOImage) => {
            acc[image.file_name] = image.id
            return acc
        }, {});
        return  items.reduce((acc: ImageDataMap, image: ImageData) => {
            acc[fileNameCOCOIdMap[image.fileData.name]] = image
            return acc;
        }, {});
    }

    public static validateCocoFormat(annotationsObject: COCOObject): void {
        const missingKeys = COCOImporter.requiredKeys.filter((key: string) => !annotationsObject.hasOwnProperty(key))
        if (missingKeys.length !== 0) {
            throw new COCOFormatValidationError(`Uploaded file does not contain all required keys: ${missingKeys}`)
        }
    }
}
