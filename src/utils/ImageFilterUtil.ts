import {
    ImageData,
    LabelLine,
    LabelPoint,
    LabelPolygon,
    LabelRect,
} from "../store/labels/types";
import { LabelType } from "../data/enums/LabelType";
import { LabelStatus } from "../data/enums/LabelStatus";
import { ImageFilterMode } from "../data/enums/ImageFilterMode";
import { ImageSortMode } from "../data/enums/ImageSortMode";
import { ImageTagFilterMode } from "../data/enums/ImageTagFilterMode";
import {
    ImageClassBooleanOperator,
    ImageClassCriteria,
    ImageClassExpressionCriteria,
    ImageListTagFilter,
    LegacyImageClassCriteria,
} from "../store/general/types";
import { ImageGroupUtil } from "./ImageGroupUtil";
import { TagUtil } from "./TagUtil";

export type ImageListFilterOptions = {
    filterMode?: ImageFilterMode;
    searchText?: string;
    classCriteria?: ImageClassCriteria[];
    // When locked, the class criteria are not evaluated anymore: images are matched against the
    // ids that matched the expression when the lock got closed.
    classCriteriaLocked?: boolean;
    lockedClassCriteriaImageIds?: string[];
    keepLabeledInUnlabeled?: boolean;
    keptUnlabeledImageIds?: string[];
    tagFilter?: ImageListTagFilter;
    sortMode?: ImageSortMode;
    lockedImageSortOrderIds?: string[];
};

export type ImagePatientGroup = {
    // Position of the group's first image in the ordered list
    start: number;
    patient: string;
    count: number;
};

type PatientSortKey = {
    patient: string;
    // The patient and the file name made comparable as plain strings (see getPatientSortKey)
    patientOrder: string;
    nameOrder: string;
    name: string;
};

type CriteriaAstNode =
    | {
        type: "label";
        labelId: string;
    }
    | {
        type: "otherLabels";
    }
    | {
        type: "not";
        child: CriteriaAstNode;
    }
    | {
        type: "and" | "or";
        left: CriteriaAstNode;
        right: CriteriaAstNode;
    };

export class ImageFilterUtil {
    public static isImageLabeled(imageData: ImageData, labelType: LabelType): boolean {
        switch (labelType) {
            case LabelType.LINE:
                return imageData.labelLines.length > 0;
            case LabelType.IMAGE_RECOGNITION:
                return imageData.labelNameIds.length > 0;
            case LabelType.POINT:
                return imageData.labelPoints
                    .filter((labelPoint: LabelPoint) => labelPoint.status === LabelStatus.ACCEPTED)
                    .length > 0;
            case LabelType.POLYGON:
                return imageData.labelPolygons.length > 0;
            case LabelType.RECT:
                return imageData.labelRects
                    .filter((labelRect: LabelRect) => labelRect.status === LabelStatus.ACCEPTED)
                    .length > 0;
            default:
                return false;
        }
    }

    public static isImageTagged(imageData: ImageData): boolean {
        return TagUtil.getImageTags(imageData).length > 0;
    }

    // The ids of the images without any tag - the snapshot the Untagged lock keeps
    public static getUntaggedImageIds(imagesData: ImageData[]): string[] {
        return imagesData
            .filter((imageData: ImageData) => !ImageFilterUtil.isImageTagged(imageData))
            .map((imageData: ImageData) => imageData.id);
    }

    private static getImageAssignedLabelIds(imageData: ImageData): Set<string> {
        const assignedLabelIds = new Set<string>(imageData.labelNameIds || []);
        assignedLabelIds.add(
            ImageGroupUtil.getGroupFilterTokenId(
                ImageGroupUtil.getImageGroupName(imageData)
            )
        );
        TagUtil.getImageTags(imageData).forEach((tagName: string) => {
            assignedLabelIds.add(TagUtil.getTagFilterTokenId(tagName));
        });

        imageData.labelRects
            .filter(
                (labelRect: LabelRect) =>
                    labelRect.status === LabelStatus.ACCEPTED && !!labelRect.labelId
            )
            .forEach((labelRect: LabelRect) => {
                if (labelRect.labelId) {
                    assignedLabelIds.add(labelRect.labelId);
                }
            });

        imageData.labelPoints
            .filter(
                (labelPoint: LabelPoint) =>
                    labelPoint.status === LabelStatus.ACCEPTED && !!labelPoint.labelId
            )
            .forEach((labelPoint: LabelPoint) => {
                if (labelPoint.labelId) {
                    assignedLabelIds.add(labelPoint.labelId);
                }
            });

        imageData.labelPolygons
            .filter((labelPolygon: LabelPolygon) => !!labelPolygon.labelId)
            .forEach((labelPolygon: LabelPolygon) => {
                if (labelPolygon.labelId) {
                    assignedLabelIds.add(labelPolygon.labelId);
                }
            });

        imageData.labelLines
            .filter((labelLine: LabelLine) => !!labelLine.labelId)
            .forEach((labelLine: LabelLine) => {
                if (labelLine.labelId) {
                    assignedLabelIds.add(labelLine.labelId);
                }
            });

        return assignedLabelIds;
    }

    public static getImageAssignedClassLabelIds(imageData: ImageData): Set<string> {
        const assignedLabelIds = new Set<string>(imageData.labelNameIds || []);

        imageData.labelRects
            .filter(
                (labelRect: LabelRect) =>
                    labelRect.status === LabelStatus.ACCEPTED && !!labelRect.labelId
            )
            .forEach((labelRect: LabelRect) => {
                if (labelRect.labelId) {
                    assignedLabelIds.add(labelRect.labelId);
                }
            });

        imageData.labelPoints
            .filter(
                (labelPoint: LabelPoint) =>
                    labelPoint.status === LabelStatus.ACCEPTED && !!labelPoint.labelId
            )
            .forEach((labelPoint: LabelPoint) => {
                if (labelPoint.labelId) {
                    assignedLabelIds.add(labelPoint.labelId);
                }
            });

        imageData.labelPolygons
            .filter((labelPolygon: LabelPolygon) => !!labelPolygon.labelId)
            .forEach((labelPolygon: LabelPolygon) => {
                if (labelPolygon.labelId) {
                    assignedLabelIds.add(labelPolygon.labelId);
                }
            });

        imageData.labelLines
            .filter((labelLine: LabelLine) => !!labelLine.labelId)
            .forEach((labelLine: LabelLine) => {
                if (labelLine.labelId) {
                    assignedLabelIds.add(labelLine.labelId);
                }
            });

        return assignedLabelIds;
    }

    private static isLegacyCriteria(
        criteria: ImageClassCriteria
    ): criteria is LegacyImageClassCriteria {
        const candidate = criteria as LegacyImageClassCriteria;
        return (
            !!candidate &&
            typeof candidate === "object" &&
            typeof candidate.labelId === "string" &&
            (candidate.mode === "include" || candidate.mode === "exclude") &&
            (candidate.operator === "and" || candidate.operator === "or")
        );
    }

    private static isExpressionCriteria(
        criteria: ImageClassCriteria
    ): criteria is ImageClassExpressionCriteria {
        const candidate = criteria as ImageClassExpressionCriteria;
        return (
            !!candidate &&
            typeof candidate === "object" &&
            (candidate.type === "label" ||
                candidate.type === "otherLabels" ||
                candidate.type === "operator" ||
                candidate.type === "parenthesis")
        );
    }

    private static convertLegacyCriteria(
        legacyCriteria: LegacyImageClassCriteria[]
    ): ImageClassExpressionCriteria[] {
        if (!legacyCriteria.length) {
            return [];
        }

        let expression: ImageClassExpressionCriteria[] = [];

        legacyCriteria.forEach((criteria: LegacyImageClassCriteria, index: number) => {
            const criterionTokens: ImageClassExpressionCriteria[] =
                criteria.mode === "exclude"
                    ? [
                        {
                            type: "operator",
                            operator: "NOT",
                        },
                        {
                            type: "label",
                            labelId: criteria.labelId,
                        },
                    ]
                    : [
                        {
                            type: "label",
                            labelId: criteria.labelId,
                        },
                    ];

            if (index === 0) {
                expression = criterionTokens;
                return;
            }

            expression = [
                {
                    type: "parenthesis",
                    value: "(",
                },
                ...expression,
                {
                    type: "operator",
                    operator: criteria.operator === "or" ? "OR" : "AND",
                },
                ...criterionTokens,
                {
                    type: "parenthesis",
                    value: ")",
                },
            ];
        });

        return expression;
    }

    public static normalizeImageClassCriteria(
        classCriteria: ImageClassCriteria[] = []
    ): ImageClassExpressionCriteria[] {
        if (!classCriteria.length) {
            return [];
        }

        const expressionCriteria = classCriteria
            .filter((criteria: ImageClassCriteria): criteria is ImageClassExpressionCriteria =>
                ImageFilterUtil.isExpressionCriteria(criteria)
            )
            .map((criteria: ImageClassExpressionCriteria): ImageClassExpressionCriteria => {
                if (criteria.type === "label") {
                    return {
                        type: "label",
                        labelId: criteria.labelId,
                    };
                }

                if (criteria.type === "otherLabels") {
                    return {
                        type: "otherLabels",
                    };
                }

                if (criteria.type === "operator") {
                    return {
                        type: "operator",
                        operator: criteria.operator,
                    };
                }

                return {
                    type: "parenthesis",
                    value: criteria.value,
                };
            });

        if (expressionCriteria.length > 0) {
            return expressionCriteria;
        }

        const legacyCriteria = classCriteria.filter((criteria: ImageClassCriteria) =>
            ImageFilterUtil.isLegacyCriteria(criteria)
        ) as LegacyImageClassCriteria[];

        return ImageFilterUtil.convertLegacyCriteria(legacyCriteria);
    }

    // Drops every criterion pointing at a deleted label. Removing one out of an expression can
    // leave it incomplete (`A AND` once B is gone), in which case the whole filter is cleared
    // rather than left in a state that silently stops filtering. Returns null when there is
    // nothing to prune.
    public static removeLabelsFromImageClassCriteria(
        classCriteria: ImageClassCriteria[] = [],
        removedLabelIds: string[] = []
    ): ImageClassExpressionCriteria[] | null {
        if (!removedLabelIds.length) {
            return null;
        }

        return ImageFilterUtil.remapLabelsInImageClassCriteria(
            classCriteria,
            new Map<string, string | null>(
                removedLabelIds.map((labelId: string): [string, null] => [labelId, null])
            )
        );
    }

    // Points every criterion at the new id of its label (e.g. a renamed tag), and drops the ones
    // remapped to null like removeLabelsFromImageClassCriteria does. Everything is remapped in a
    // single pass, so swapped ids cannot get mixed up. Returns null when no criterion is affected.
    public static remapLabelsInImageClassCriteria(
        classCriteria: ImageClassCriteria[] = [],
        labelIdRemap: Map<string, string | null> = new Map()
    ): ImageClassExpressionCriteria[] | null {
        const normalizedCriteria = ImageFilterUtil.normalizeImageClassCriteria(classCriteria);
        const isRemappedLabelCriteria = (criteria: ImageClassExpressionCriteria): boolean =>
            criteria.type === "label" && labelIdRemap.has(criteria.labelId);

        if (!normalizedCriteria.some(isRemappedLabelCriteria)) {
            return null;
        }

        const remappedCriteria: ImageClassExpressionCriteria[] = [];
        normalizedCriteria.forEach((criteria: ImageClassExpressionCriteria) => {
            if (criteria.type !== "label" || !labelIdRemap.has(criteria.labelId)) {
                remappedCriteria.push(criteria);
                return;
            }

            const labelId = labelIdRemap.get(criteria.labelId);
            if (labelId !== null) {
                remappedCriteria.push({
                    type: "label",
                    labelId,
                });
            }
        });

        return ImageFilterUtil.isImageClassCriteriaValid(remappedCriteria)
            ? remappedCriteria
            : [];
    }

    private static parseImageClassCriteria(
        criteriaTokens: ImageClassExpressionCriteria[]
    ): CriteriaAstNode | null {
        let index = 0;

        const peek = (): ImageClassExpressionCriteria | null =>
            index < criteriaTokens.length ? criteriaTokens[index] : null;

        const consume = (): ImageClassExpressionCriteria | null => {
            const token = peek();
            if (token) {
                index += 1;
            }
            return token;
        };

        const matchOperator = (operator: ImageClassBooleanOperator): boolean => {
            const token = peek();
            if (token?.type === "operator" && token.operator === operator) {
                index += 1;
                return true;
            }
            return false;
        };

        const parseExpression = (): CriteriaAstNode | null => parseOr();

        const parseOr = (): CriteriaAstNode | null => {
            let left = parseAnd();
            if (!left) {
                return null;
            }

            while (matchOperator("OR")) {
                const right = parseAnd();
                if (!right) {
                    return null;
                }

                left = {
                    type: "or",
                    left,
                    right,
                };
            }

            return left;
        };

        const parseAnd = (): CriteriaAstNode | null => {
            let left = parseUnary();
            if (!left) {
                return null;
            }

            while (matchOperator("AND")) {
                const right = parseUnary();
                if (!right) {
                    return null;
                }

                left = {
                    type: "and",
                    left,
                    right,
                };
            }

            return left;
        };

        const parseUnary = (): CriteriaAstNode | null => {
            if (matchOperator("NOT")) {
                const child = parseUnary();
                if (!child) {
                    return null;
                }

                return {
                    type: "not",
                    child,
                };
            }

            return parsePrimary();
        };

        const parsePrimary = (): CriteriaAstNode | null => {
            const token = consume();
            if (!token) {
                return null;
            }

            if (token.type === "label") {
                return {
                    type: "label",
                    labelId: token.labelId,
                };
            }

            if (token.type === "otherLabels") {
                return {
                    type: "otherLabels",
                };
            }

            if (token.type === "parenthesis" && token.value === "(") {
                const node = parseExpression();
                if (!node) {
                    return null;
                }

                const closing = consume();
                if (
                    !closing ||
                    closing.type !== "parenthesis" ||
                    closing.value !== ")"
                ) {
                    return null;
                }

                return node;
            }

            return null;
        };

        const rootNode = parseExpression();
        if (!rootNode || index !== criteriaTokens.length) {
            return null;
        }

        return rootNode;
    }

    private static getReferencedClassLabelIds(
        criteriaTokens: ImageClassExpressionCriteria[]
    ): Set<string> {
        const labelIds = new Set<string>();
        criteriaTokens.forEach((criteria: ImageClassExpressionCriteria) => {
            if (
                criteria.type === "label" &&
                !ImageGroupUtil.isGroupFilterTokenId(criteria.labelId)
            ) {
                labelIds.add(criteria.labelId);
            }
        });
        return labelIds;
    }

    public static isImageClassCriteriaValid(
        classCriteria: ImageClassCriteria[] = []
    ): boolean {
        const normalizedCriteria = ImageFilterUtil.normalizeImageClassCriteria(classCriteria);
        if (!normalizedCriteria.length) {
            return true;
        }

        return !!ImageFilterUtil.parseImageClassCriteria(normalizedCriteria);
    }

    private static evaluateImageClassCriteria(
        node: CriteriaAstNode,
        assignedLabelIds: Set<string>,
        assignedClassLabelIds: Set<string>,
        referencedClassLabelIds: Set<string>
    ): boolean {
        switch (node.type) {
            case "label":
                return assignedLabelIds.has(node.labelId);
            case "otherLabels":
                return Array.from(assignedClassLabelIds).some(
                    (labelId: string) => !referencedClassLabelIds.has(labelId)
                );
            case "not":
                return !ImageFilterUtil.evaluateImageClassCriteria(
                    node.child,
                    assignedLabelIds,
                    assignedClassLabelIds,
                    referencedClassLabelIds
                );
            case "and":
                return (
                    ImageFilterUtil.evaluateImageClassCriteria(
                        node.left,
                        assignedLabelIds,
                        assignedClassLabelIds,
                        referencedClassLabelIds
                    ) &&
                    ImageFilterUtil.evaluateImageClassCriteria(
                        node.right,
                        assignedLabelIds,
                        assignedClassLabelIds,
                        referencedClassLabelIds
                    )
                );
            case "or":
                return (
                    ImageFilterUtil.evaluateImageClassCriteria(
                        node.left,
                        assignedLabelIds,
                        assignedClassLabelIds,
                        referencedClassLabelIds
                    ) ||
                    ImageFilterUtil.evaluateImageClassCriteria(
                        node.right,
                        assignedLabelIds,
                        assignedClassLabelIds,
                        referencedClassLabelIds
                    )
                );
            default:
                return true;
        }
    }

    // The search box accepts a list of names separated by commas (or newlines, when a list gets
    // pasted in), and keeps an image as soon as it matches any one of them.
    public static parseSearchTerms(searchText: string): string[] {
        return (searchText || "")
            .split(/[,\n]/)
            .map((term: string) => term.trim().toLowerCase())
            .filter((term: string) => term.length > 0);
    }

    private static getImageLastModified(imageData: ImageData): number {
        const lastModified = imageData?.fileData?.lastModified;
        return typeof lastModified === "number" && !Number.isNaN(lastModified)
            ? lastModified
            : 0;
    }

    private static readonly IMAGE_EXTENSION = /\.[A-Za-z][A-Za-z0-9]{1,4}$/;
    // A half of a double screen ('..._split1.jpg'): both halves belong to the same frame
    private static readonly SPLIT_HALF = /_split_?\d+$/i;
    // A frame extracted from a video: '<patient>.mp4_00191'
    private static readonly VIDEO_FRAME = /^(.+?)\.(?:mp4|avi|mov|wmv|mkv)(?:[._-]\d+)?$/i;
    // A frame numbered after a dot: '<patient>.00003088'
    private static readonly DOTTED_FRAME = /^(.+)\.\d+$/;

    // The patient (video, sequence) an image file belongs to, read from its name:
    // 'E0124_IMG_20200629_2_80.mp4_00191.jpg' -> 'E0124_IMG_20200629_2_80',
    // 'MCS2020.XX.XX-Quarello_view_D.quality_good.dev_physio.00003088.jpg'
    //   -> 'MCS2020.XX.XX-Quarello_view_D.quality_good.dev_physio',
    // 'E0125_IMG_20200817_2_68.jpg' -> 'E0125_IMG_20200817_2_68' (a single image is its own patient).
    public static getPatientKey(fileName: string): string {
        return ImageFilterUtil.getNameSortKey(fileName || "").patient;
    }

    // Each name is only read once: the list gets sorted again whenever an image changes
    private static nameSortKeyCache = new Map<string, PatientSortKey>();

    // Case insensitive, and numbers compared by value: every run of digits is padded to the
    // same width, so that '00191' < '00200' < '01000' and 'E9' < 'E10' as plain strings - much
    // faster to compare than with Intl.Collator.
    private static toOrderString(text: string): string {
        return text.toLowerCase().replace(/\d+/g, (digits: string) => digits.padStart(16, "0"));
    }

    private static getNameSortKey(name: string): PatientSortKey {
        let sortKey = ImageFilterUtil.nameSortKeyCache.get(name);
        if (sortKey === undefined) {
            const patient = ImageFilterUtil.readPatientKey(name);
            sortKey = {
                patient,
                patientOrder: ImageFilterUtil.toOrderString(patient),
                nameOrder: ImageFilterUtil.toOrderString(name),
                name,
            };
            ImageFilterUtil.nameSortKeyCache.set(name, sortKey);
        }
        return sortKey;
    }

    private static compareStrings(textA: string, textB: string): number {
        return textA < textB ? -1 : textA > textB ? 1 : 0;
    }

    private static readPatientKey(fileName: string): string {
        const stem = fileName
            .trim()
            .replace(ImageFilterUtil.IMAGE_EXTENSION, "")
            .replace(ImageFilterUtil.SPLIT_HALF, "");

        const videoFrame = stem.match(ImageFilterUtil.VIDEO_FRAME);
        if (videoFrame) {
            return videoFrame[1];
        }

        const dottedFrame = stem.match(ImageFilterUtil.DOTTED_FRAME);
        if (dottedFrame) {
            return dottedFrame[1];
        }

        return stem;
    }

    private static getImageName(imageData: ImageData): string {
        return imageData?.fileData?.name || "";
    }

    private static getPatientSortKey(imageData: ImageData): PatientSortKey {
        return ImageFilterUtil.getNameSortKey(ImageFilterUtil.getImageName(imageData));
    }

    // The runs of consecutive images sharing a patient in an already ordered list of indices:
    // where each run starts in that list, its patient and its length.
    public static getPatientGroups(
        imagesData: ImageData[],
        orderedIndices: number[]
    ): ImagePatientGroup[] {
        const groups: ImagePatientGroup[] = [];
        orderedIndices.forEach((imageIndex: number, position: number) => {
            const patient = ImageFilterUtil.getPatientKey(
                ImageFilterUtil.getImageName(imagesData[imageIndex])
            );
            const lastGroup = groups[groups.length - 1];
            if (lastGroup && lastGroup.patient === patient) {
                lastGroup.count += 1;
            } else {
                groups.push({ start: position, patient, count: 1 });
            }
        });
        return groups;
    }

    // Negative when the image at indexA comes first in the requested order. Falls back to the
    // original upload order, which is also the whole ordering in DEFAULT mode.
    private static compareImageIndices(
        imagesData: ImageData[],
        indexA: number,
        indexB: number,
        sortMode: ImageSortMode,
        patientSortKeys?: PatientSortKey[]
    ): number {
        if (sortMode === ImageSortMode.BY_PATIENT) {
            const keyA = patientSortKeys?.[indexA] ??
                ImageFilterUtil.getPatientSortKey(imagesData[indexA]);
            const keyB = patientSortKeys?.[indexB] ??
                ImageFilterUtil.getPatientSortKey(imagesData[indexB]);
            const delta =
                ImageFilterUtil.compareStrings(keyA.patientOrder, keyB.patientOrder) ||
                // Two patients written alike but for case or zero padding must not get mixed up
                ImageFilterUtil.compareStrings(keyA.patient, keyB.patient) ||
                ImageFilterUtil.compareStrings(keyA.nameOrder, keyB.nameOrder) ||
                ImageFilterUtil.compareStrings(keyA.name, keyB.name);
            if (delta !== 0) {
                return delta;
            }
        }

        if (sortMode === ImageSortMode.MODIFIED_DATE_ASC ||
            sortMode === ImageSortMode.MODIFIED_DATE_DESC) {
            const lastModifiedDelta =
                ImageFilterUtil.getImageLastModified(imagesData[indexA]) -
                ImageFilterUtil.getImageLastModified(imagesData[indexB]);

            if (lastModifiedDelta !== 0) {
                return sortMode === ImageSortMode.MODIFIED_DATE_DESC
                    ? -lastModifiedDelta
                    : lastModifiedDelta;
            }
        }

        return indexA - indexB;
    }

    // A locked order is a snapshot of the image ids as they were ordered when the lock got closed.
    // It takes precedence over the live modified dates, so a file being touched while the app is
    // open cannot move it around anymore. Images imported after the lock have no frozen rank and
    // are kept after the frozen ones, ordered by the active sort mode.
    private static createImageOrderComparator(
        imagesData: ImageData[],
        sortMode: ImageSortMode,
        lockedImageSortOrderIds: string[]
    ): (indexA: number, indexB: number) => number {
        const lockedRankByImageId = new Map<string, number>();
        if (sortMode !== ImageSortMode.DEFAULT) {
            lockedImageSortOrderIds.forEach((imageId: string, rank: number) => {
                lockedRankByImageId.set(imageId, rank);
            });
        }

        const getLockedRank = (index: number): number | undefined =>
            lockedRankByImageId.get(imagesData[index]?.id);

        // Read once per image rather than at each of the n log n comparisons
        const patientSortKeys: PatientSortKey[] | undefined = sortMode === ImageSortMode.BY_PATIENT
            ? imagesData.map(ImageFilterUtil.getPatientSortKey)
            : undefined;

        return (indexA: number, indexB: number): number => {
            const lockedRankA = getLockedRank(indexA);
            const lockedRankB = getLockedRank(indexB);

            if (lockedRankA !== undefined && lockedRankB !== undefined) {
                return lockedRankA !== lockedRankB
                    ? lockedRankA - lockedRankB
                    : indexA - indexB;
            }
            if (lockedRankA !== undefined) {
                return -1;
            }
            if (lockedRankB !== undefined) {
                return 1;
            }

            return ImageFilterUtil.compareImageIndices(
                imagesData, indexA, indexB, sortMode, patientSortKeys
            );
        };
    }

    public static sortImageIndices(
        imagesData: ImageData[],
        indices: number[],
        sortMode: ImageSortMode = ImageSortMode.DEFAULT,
        lockedImageSortOrderIds: string[] = []
    ): number[] {
        if (sortMode === ImageSortMode.DEFAULT) {
            return indices;
        }

        return [...indices].sort(
            ImageFilterUtil.createImageOrderComparator(
                imagesData,
                sortMode,
                lockedImageSortOrderIds
            )
        );
    }

    // Position, inside an already ordered list of indices, of the first image that comes after
    // the reference image in the active order. Used to move on to the next image when the
    // reference one is not part of the list anymore. Returns -1 when there is none.
    public static findNextOrderedPosition(
        imagesData: ImageData[],
        orderedIndices: number[],
        referenceIndex: number,
        sortMode: ImageSortMode = ImageSortMode.DEFAULT,
        lockedImageSortOrderIds: string[] = []
    ): number {
        const compareImages = ImageFilterUtil.createImageOrderComparator(
            imagesData,
            sortMode,
            lockedImageSortOrderIds
        );
        return orderedIndices.findIndex((index: number) =>
            compareImages(index, referenceIndex) > 0
        );
    }

    // Snapshot of every image id in the order the active sort mode puts them in - taken over the
    // whole list, not just the filtered one, so images coming back into the list later on still
    // have a frozen rank.
    public static getImageSortOrderSnapshot(
        imagesData: ImageData[],
        sortMode: ImageSortMode
    ): string[] {
        return ImageFilterUtil
            .sortImageIndices(
                imagesData,
                imagesData.map((_: ImageData, index: number) => index),
                sortMode
            )
            .map((index: number) => imagesData[index].id);
    }

    // Snapshot of the ids of every image matching the class criteria expression, taken over the
    // whole list and ignoring the search text and the status filter - those keep applying live on
    // top of a frozen result, so they must not be baked into it.
    public static getImageClassCriteriaSnapshot(
        imagesData: ImageData[],
        classCriteria: ImageClassCriteria[]
    ): string[] {
        return ImageFilterUtil
            .getFilteredImageIndices(imagesData, LabelType.RECT, { classCriteria })
            .map((index: number) => imagesData[index].id);
    }

    // The image list, the navigation, the bottom bar and the statistics all ask for the same list,
    // and the list asks again for every thumbnail it draws: the last results are kept and given
    // back as long as their inputs are the same. imagesData is always replaced, never changed in
    // place, when an image changes - so the same reference means the same images.
    // The returned array is shared: callers must not change it.
    private static readonly FILTER_CACHE_SIZE = 4;
    private static filterCache: {
        imagesData: ImageData[];
        labelType: LabelType;
        options: unknown[];
        result: number[];
    }[] = [];

    private static getFilterCacheOptions(options: ImageListFilterOptions): unknown[] {
        return [
            options.filterMode ?? ImageFilterMode.ALL,
            options.searchText ?? "",
            options.classCriteria ?? [],
            options.classCriteriaLocked ?? false,
            options.lockedClassCriteriaImageIds ?? [],
            options.keepLabeledInUnlabeled ?? false,
            options.keptUnlabeledImageIds ?? [],
            options.tagFilter ?? null,
            options.sortMode ?? ImageSortMode.DEFAULT,
            options.lockedImageSortOrderIds ?? [],
        ];
    }

    private static isSameFilterOption(optionA: unknown, optionB: unknown): boolean {
        if (optionA === optionB) {
            return true;
        }
        // An empty list is often written as a new [] - any two of them are the same option
        return Array.isArray(optionA) && Array.isArray(optionB) &&
            optionA.length === 0 && optionB.length === 0;
    }

    public static getFilteredImageIndices(
        imagesData: ImageData[],
        labelType: LabelType,
        options: ImageListFilterOptions = {}
    ): number[] {
        const cacheOptions = ImageFilterUtil.getFilterCacheOptions(options);
        const cacheIndex = ImageFilterUtil.filterCache.findIndex((entry) =>
            entry.imagesData === imagesData &&
            entry.labelType === labelType &&
            entry.options.every((option: unknown, index: number) =>
                ImageFilterUtil.isSameFilterOption(option, cacheOptions[index]))
        );

        if (cacheIndex !== -1) {
            const [entry] = ImageFilterUtil.filterCache.splice(cacheIndex, 1);
            ImageFilterUtil.filterCache.unshift(entry);
            return entry.result;
        }

        const result = ImageFilterUtil.computeFilteredImageIndices(imagesData, labelType, options);
        ImageFilterUtil.filterCache.unshift({ imagesData, labelType, options: cacheOptions, result });
        ImageFilterUtil.filterCache.length = Math.min(
            ImageFilterUtil.filterCache.length,
            ImageFilterUtil.FILTER_CACHE_SIZE
        );
        return result;
    }

    private static computeFilteredImageIndices(
        imagesData: ImageData[],
        labelType: LabelType,
        {
            filterMode = ImageFilterMode.ALL,
            searchText = "",
            classCriteria = [],
            classCriteriaLocked = false,
            lockedClassCriteriaImageIds = [],
            keepLabeledInUnlabeled = false,
            keptUnlabeledImageIds = [],
            tagFilter = null,
            sortMode = ImageSortMode.DEFAULT,
            lockedImageSortOrderIds = [],
        }: ImageListFilterOptions = {}
    ): number[] {
        const searchTerms = ImageFilterUtil.parseSearchTerms(searchText);
        const normalizedCriteria = ImageFilterUtil.normalizeImageClassCriteria(classCriteria);
        const criteriaAst = normalizedCriteria.length > 0
            ? ImageFilterUtil.parseImageClassCriteria(normalizedCriteria)
            : null;
        const referencedClassLabelIds = ImageFilterUtil.getReferencedClassLabelIds(normalizedCriteria);
        const hasValidCriteria = normalizedCriteria.length === 0 || !!criteriaAst;
        const keptUnlabeledImageIdSet = new Set<string>(keptUnlabeledImageIds);
        const lockedClassCriteriaImageIdSet = new Set<string>(lockedClassCriteriaImageIds);
        const tagFilterMode: ImageTagFilterMode = tagFilter?.mode ?? ImageTagFilterMode.ALL;
        const lockedUntaggedImageIdSet = tagFilter?.untaggedLocked
            ? new Set<string>(tagFilter.lockedUntaggedImageIds)
            : null;

        const filteredIndices = imagesData
            .map((image, index) => ({ image, index }))
            .filter(({ image, index }) => {
                const filename = (image.fileData?.name || "").toLowerCase();
                const matchesSearch =
                    searchTerms.length === 0 ||
                    searchTerms.some((term: string) => filename.includes(term));

                let matchesFilter = true;
                if (filterMode === ImageFilterMode.LABELED) {
                    matchesFilter = ImageFilterUtil.isImageLabeled(image, labelType);
                } else if (filterMode === ImageFilterMode.UNLABELED) {
                    matchesFilter = keepLabeledInUnlabeled
                        ? keptUnlabeledImageIdSet.has(image.id)
                        : !ImageFilterUtil.isImageLabeled(image, labelType);
                }

                let matchesTagFilter = true;
                if (tagFilterMode === ImageTagFilterMode.TAGGED) {
                    matchesTagFilter = ImageFilterUtil.isImageTagged(image);
                } else if (tagFilterMode === ImageTagFilterMode.UNTAGGED) {
                    matchesTagFilter = lockedUntaggedImageIdSet
                        ? lockedUntaggedImageIdSet.has(image.id)
                        : !ImageFilterUtil.isImageTagged(image);
                }

                const assignedLabelIds = ImageFilterUtil.getImageAssignedLabelIds(image);
                const assignedClassLabelIds = ImageFilterUtil.getImageAssignedClassLabelIds(image);

                let criteriaResult = true;
                if (classCriteriaLocked) {
                    criteriaResult = lockedClassCriteriaImageIdSet.has(image.id);
                } else if (criteriaAst && hasValidCriteria) {
                    criteriaResult = ImageFilterUtil.evaluateImageClassCriteria(
                        criteriaAst,
                        assignedLabelIds,
                        assignedClassLabelIds,
                        referencedClassLabelIds
                    );
                }

                return matchesSearch && matchesFilter && matchesTagFilter && criteriaResult;
            })
            .map(({ index }) => index);

        return ImageFilterUtil.sortImageIndices(
            imagesData,
            filteredIndices,
            sortMode,
            lockedImageSortOrderIds
        );
    }
}
