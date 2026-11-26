import { ImageFilterMode } from '../../data/enums/ImageFilterMode';
import { ImageSortMode } from '../../data/enums/ImageSortMode';
import { ImageTagFilterMode } from '../../data/enums/ImageTagFilterMode';
import { LabelType } from '../../data/enums/LabelType';
import { LabelStatus } from '../../data/enums/LabelStatus';
import { ImageClassCriteria } from '../../store/general/types';
import { ImageData } from '../../store/labels/types';
import { ImageFilterUtil } from '../ImageFilterUtil';
import { ImageGroupUtil } from '../ImageGroupUtil';
import { TagUtil } from '../TagUtil';

const createImageData = (
    id: string,
    labelIds: string[],
    groupName?: string,
    lastModified?: number
): ImageData => ({
    id,
    fileData: new File([''], `${id}.png`, { type: 'image/png', lastModified }),
    groupName,
    loadStatus: true,
    labelRects: [],
    labelPoints: [],
    labelLines: [],
    labelPolygons: [],
    labelNameIds: labelIds,
    imgWidth: 640,
    imgHeight: 480,
    isVisitedByYOLOObjectDetector: false,
    isVisitedBySSDObjectDetector: false,
    isVisitedByPoseDetector: false,
    isVisitedByRoboflowAPI: false,
});

const getFilteredIndices = (
    imagesData: ImageData[],
    criteria: ImageClassCriteria[]
): number[] =>
    ImageFilterUtil.getFilteredImageIndices(imagesData, LabelType.RECT, {
        classCriteria: criteria,
    });

describe('ImageFilterUtil image list status filters', () => {
    it('should optionally keep labeled images visible in Unlabeled', () => {
        const images = [
            createImageData('image-0', []),
            {
                ...createImageData('image-1', []),
                labelRects: [{
                    id: 'rect-0',
                    labelId: 'A',
                    isVisible: true,
                    rect: {
                        x: 0,
                        y: 0,
                        width: 10,
                        height: 10,
                    },
                    isCreatedByAI: false,
                    status: LabelStatus.ACCEPTED,
                    suggestedLabel: null,
                }],
            },
            createImageData('image-2', []),
        ];

        expect(ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, {
            filterMode: ImageFilterMode.UNLABELED,
        })).toEqual([0, 2]);

        expect(ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, {
            filterMode: ImageFilterMode.UNLABELED,
            keepLabeledInUnlabeled: true,
            keptUnlabeledImageIds: ['image-0', 'image-1'],
        })).toEqual([0, 1]);
    });
});

describe('ImageFilterUtil image class criteria expression support', () => {
    it('should filter by imported image groups', () => {
        const images = [
            createImageData('image-0', ['A']),
            createImageData('image-1', ['A'], 'review_batch'),
            createImageData('image-2', ['B'], 'review_batch'),
        ];

        const criteria: ImageClassCriteria[] = [
            { type: 'label', labelId: ImageGroupUtil.getGroupFilterTokenId('review_batch') },
            { type: 'operator', operator: 'AND' },
            { type: 'label', labelId: 'A' },
        ];

        expect(getFilteredIndices(images, criteria)).toEqual([1]);
    });

    it('should evaluate expressions with AND, OR and NOT', () => {
        const images = [
            createImageData('image-0', ['A']),
            createImageData('image-1', ['A', 'B']),
            createImageData('image-2', ['B', 'C']),
        ];

        const criteria: ImageClassCriteria[] = [
            { type: 'label', labelId: 'A' },
            { type: 'operator', operator: 'AND' },
            { type: 'operator', operator: 'NOT' },
            { type: 'label', labelId: 'B' },
            { type: 'operator', operator: 'OR' },
            { type: 'label', labelId: 'C' },
        ];

        expect(getFilteredIndices(images, criteria)).toEqual([0, 2]);
    });

    it('should respect parentheses precedence', () => {
        const images = [
            createImageData('image-0', ['A']),
            createImageData('image-1', ['A', 'B']),
            createImageData('image-2', ['A', 'C']),
            createImageData('image-3', ['B', 'C']),
        ];

        const criteria: ImageClassCriteria[] = [
            { type: 'label', labelId: 'A' },
            { type: 'operator', operator: 'AND' },
            { type: 'parenthesis', value: '(' },
            { type: 'label', labelId: 'B' },
            { type: 'operator', operator: 'OR' },
            { type: 'label', labelId: 'C' },
            { type: 'parenthesis', value: ')' },
        ];

        expect(getFilteredIndices(images, criteria)).toEqual([1, 2]);
    });

    it('should support excluding other classes without counting image groups as classes', () => {
        const images = [
            createImageData('image-0', ['A']),
            createImageData('image-1', ['A', 'B']),
            createImageData('image-2', ['A'], 'review_batch'),
            createImageData('image-3', ['B']),
        ];

        expect(getFilteredIndices(images, [{ type: 'label', labelId: 'A' }]))
            .toEqual([0, 1, 2]);
        expect(getFilteredIndices(images, [
            { type: 'label', labelId: 'A' },
            { type: 'operator', operator: 'AND' },
            { type: 'operator', operator: 'NOT' },
            { type: 'otherLabels' },
        ])).toEqual([0, 2]);
    });

    it('should keep all images when expression is invalid', () => {
        const images = [
            createImageData('image-0', ['A']),
            createImageData('image-1', ['B']),
        ];

        const invalidCriteria: ImageClassCriteria[] = [
            { type: 'label', labelId: 'A' },
            { type: 'operator', operator: 'AND' },
        ];

        expect(ImageFilterUtil.isImageClassCriteriaValid(invalidCriteria)).toBe(false);
        expect(getFilteredIndices(images, invalidCriteria)).toEqual([0, 1]);
    });

    it('should preserve legacy left-to-right criteria semantics', () => {
        const images = [
            createImageData('image-0', ['A']),
            createImageData('image-1', ['B', 'C']),
            createImageData('image-2', ['A', 'C']),
            createImageData('image-3', ['B']),
        ];

        const legacyCriteria: ImageClassCriteria[] = [
            { labelId: 'A', mode: 'include', operator: 'and' },
            { labelId: 'B', mode: 'include', operator: 'or' },
            { labelId: 'C', mode: 'include', operator: 'and' },
        ];

        expect(ImageFilterUtil.isImageClassCriteriaValid(legacyCriteria)).toBe(true);
        expect(getFilteredIndices(images, legacyCriteria)).toEqual([1, 2]);
    });
});

describe('ImageFilterUtil filename search', () => {
    const images = [
        createImageData('alpha', []),
        createImageData('beta', []),
        createImageData('gamma', []),
    ];

    const searchFor = (searchText: string): number[] =>
        ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, { searchText });

    it('should keep matching a single name', () => {
        expect(searchFor('beta')).toEqual([1]);
        expect(searchFor('BETA')).toEqual([1]);
    });

    it('should keep images matching any name of a comma separated list', () => {
        expect(searchFor('alpha,gamma')).toEqual([0, 2]);
        expect(searchFor(' alpha.png , GAMMA ')).toEqual([0, 2]);
        expect(searchFor('alpha,,')).toEqual([0]);
        expect(searchFor('alpha\nbeta')).toEqual([0, 1]);
    });

    it('should keep every image when no name is given', () => {
        expect(searchFor('')).toEqual([0, 1, 2]);
        expect(searchFor(' , ')).toEqual([0, 1, 2]);
    });
});

describe('ImageFilterUtil sorting by modified date', () => {
    const images = [
        createImageData('image-0', [], undefined, 3000),
        createImageData('image-1', [], undefined, 1000),
        createImageData('image-2', [], undefined, 2000),
    ];

    const sortedIndices = (sortMode: ImageSortMode): number[] =>
        ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, { sortMode });

    it('should keep the import order by default', () => {
        expect(sortedIndices(ImageSortMode.DEFAULT)).toEqual([0, 1, 2]);
    });

    it('should order images by modified date in both directions', () => {
        expect(sortedIndices(ImageSortMode.MODIFIED_DATE_ASC)).toEqual([1, 2, 0]);
        expect(sortedIndices(ImageSortMode.MODIFIED_DATE_DESC)).toEqual([0, 2, 1]);
    });

    it('should resolve the next image in the active order', () => {
        // image-1 (the oldest one) dropped out of the list - the image taking its place
        // depends on the active order.
        expect(ImageFilterUtil.findNextOrderedPosition(
            images,
            [0, 2],
            1,
            ImageSortMode.DEFAULT
        )).toEqual(1);

        expect(ImageFilterUtil.findNextOrderedPosition(
            images,
            [2, 0],
            1,
            ImageSortMode.MODIFIED_DATE_ASC
        )).toEqual(0);

        expect(ImageFilterUtil.findNextOrderedPosition(
            images,
            [0, 2],
            1,
            ImageSortMode.MODIFIED_DATE_DESC
        )).toEqual(-1);
    });
});

describe('ImageFilterUtil frozen sort order', () => {
    const buildImages = (lastModifiedByImage: number[]): ImageData[] =>
        lastModifiedByImage.map((lastModified: number, index: number) =>
            createImageData(`image-${index}`, [], undefined, lastModified)
        );

    const sortedIds = (images: ImageData[], lockedIds: string[]): string[] =>
        ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, {
            sortMode: ImageSortMode.MODIFIED_DATE_ASC,
            lockedImageSortOrderIds: lockedIds,
        }).map((index: number) => images[index].id);

    it('should snapshot the order of every image', () => {
        expect(ImageFilterUtil.getImageSortOrderSnapshot(
            buildImages([3000, 1000, 2000]),
            ImageSortMode.MODIFIED_DATE_ASC
        )).toEqual(['image-1', 'image-2', 'image-0']);
    });

    it('should keep the frozen order when a file gets modified afterwards', () => {
        const images = buildImages([3000, 1000, 2000]);
        const lockedIds = ImageFilterUtil.getImageSortOrderSnapshot(
            images,
            ImageSortMode.MODIFIED_DATE_ASC
        );

        // image-1, the oldest one when the order got frozen, is now the most recent one.
        const touchedImages = buildImages([3000, 9000, 2000]);

        expect(sortedIds(touchedImages, [])).toEqual(['image-2', 'image-0', 'image-1']);
        expect(sortedIds(touchedImages, lockedIds)).toEqual(lockedIds);
    });

    it('should append images imported after the order got frozen', () => {
        const images = buildImages([3000, 1000]);
        const lockedIds = ImageFilterUtil.getImageSortOrderSnapshot(
            images,
            ImageSortMode.MODIFIED_DATE_ASC
        );
        const imagesWithImports = [
            ...images,
            createImageData('image-2', [], undefined, 500),
            createImageData('image-3', [], undefined, 100),
        ];

        expect(sortedIds(imagesWithImports, lockedIds))
            .toEqual(['image-1', 'image-0', 'image-3', 'image-2']);
    });

    it('should ignore a frozen order while sorting by import order', () => {
        const images = buildImages([3000, 1000, 2000]);

        expect(ImageFilterUtil.sortImageIndices(
            images,
            [0, 1, 2],
            ImageSortMode.DEFAULT,
            ['image-2', 'image-1', 'image-0']
        )).toEqual([0, 1, 2]);
    });
});

describe('ImageFilterUtil frozen class criteria', () => {
    const criteria: ImageClassCriteria[] = [{ type: 'label', labelId: 'A' }];

    const filteredIds = (
        images: ImageData[],
        lockedIds: string[],
        searchText: string = ''
    ): string[] =>
        ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, {
            searchText,
            classCriteria: criteria,
            classCriteriaLocked: true,
            lockedClassCriteriaImageIds: lockedIds,
        }).map((index: number) => images[index].id);

    it('should snapshot the images matching the expression', () => {
        const images = [
            createImageData('image-0', ['A']),
            createImageData('image-1', ['B']),
            createImageData('image-2', ['A', 'B']),
        ];

        expect(ImageFilterUtil.getImageClassCriteriaSnapshot(images, criteria))
            .toEqual(['image-0', 'image-2']);
    });

    it('should keep a frozen image after its labels stop matching', () => {
        const lockedIds = ImageFilterUtil.getImageClassCriteriaSnapshot(
            [createImageData('image-0', ['A']), createImageData('image-1', ['B'])],
            criteria
        );
        const relabeledImages = [createImageData('image-0', ['B']), createImageData('image-1', ['B'])];

        expect(filteredIds(relabeledImages, lockedIds)).toEqual(['image-0']);
    });

    it('should not add an image that starts matching after the lock', () => {
        const lockedIds = ImageFilterUtil.getImageClassCriteriaSnapshot(
            [createImageData('image-0', ['A']), createImageData('image-1', ['B'])],
            criteria
        );
        const relabeledImages = [createImageData('image-0', ['A']), createImageData('image-1', ['A'])];

        expect(filteredIds(relabeledImages, lockedIds)).toEqual(['image-0']);
    });

    it('should keep applying the search and the status filter on top of the lock', () => {
        const images = [
            createImageData('alpha', ['A']),
            createImageData('beta', ['A']),
            {
                ...createImageData('gamma', ['A']),
                labelRects: [{
                    id: 'rect-0',
                    labelId: 'A',
                    isVisible: true,
                    rect: { x: 0, y: 0, width: 10, height: 10 },
                    isCreatedByAI: false,
                    status: LabelStatus.ACCEPTED,
                    suggestedLabel: null,
                }],
            },
        ];
        const lockedIds = ImageFilterUtil.getImageClassCriteriaSnapshot(images, criteria);

        // The snapshot itself ignores the search and the status filter.
        expect(lockedIds).toEqual(['alpha', 'beta', 'gamma']);
        expect(filteredIds(images, lockedIds, 'beta')).toEqual(['beta']);
        expect(ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, {
            filterMode: ImageFilterMode.UNLABELED,
            classCriteria: criteria,
            classCriteriaLocked: true,
            lockedClassCriteriaImageIds: lockedIds,
        })).toEqual([0, 1]);
    });
});

describe('ImageFilterUtil removeLabelsFromImageClassCriteria', () => {
    it('should return null when nothing references a removed label', () => {
        const criteria: ImageClassCriteria[] = [{ type: 'label', labelId: 'A' }];

        expect(ImageFilterUtil.removeLabelsFromImageClassCriteria(criteria, ['B'])).toBeNull();
        expect(ImageFilterUtil.removeLabelsFromImageClassCriteria(criteria, [])).toBeNull();
    });

    it('should clear a filter made of the removed label only', () => {
        const criteria: ImageClassCriteria[] = [{ type: 'label', labelId: 'A' }];

        expect(ImageFilterUtil.removeLabelsFromImageClassCriteria(criteria, ['A'])).toEqual([]);
    });

    it('should clear the whole filter when the remaining expression is incomplete', () => {
        const criteria: ImageClassCriteria[] = [
            { type: 'label', labelId: 'A' },
            { type: 'operator', operator: 'AND' },
            { type: 'label', labelId: 'B' },
        ];

        expect(ImageFilterUtil.removeLabelsFromImageClassCriteria(criteria, ['B'])).toEqual([]);
    });

    it('should leave a cleared filter in a valid state', () => {
        const criteria: ImageClassCriteria[] = [
            { type: 'label', labelId: 'A' },
            { type: 'operator', operator: 'AND' },
            { type: 'label', labelId: 'B' },
        ];

        // 'A AND' on its own would silently stop filtering anything.
        expect(ImageFilterUtil.isImageClassCriteriaValid(
            ImageFilterUtil.removeLabelsFromImageClassCriteria(criteria, ['A'])
        )).toBe(true);
    });
});

describe('ImageFilterUtil tag criteria', () => {
    const tagCriteria = (tagName: string): ImageClassCriteria => ({
        type: 'label',
        labelId: TagUtil.getTagFilterTokenId(tagName),
    });

    const withTags = (imageData: ImageData, tags: string[]): ImageData => ({ ...imageData, tags });

    const images = [
        withTags(createImageData('image-0', ['A']), ['Patho']),
        withTags(createImageData('image-1', ['A']), ['Physio']),
        withTags(createImageData('image-2', []), ['Patho', 'TGA']),
        createImageData('image-3', ['B']),
    ];

    it('should filter by a tag on its own', () => {
        expect(getFilteredIndices(images, [tagCriteria('Patho')])).toEqual([0, 2]);
    });

    it('should combine classes and tags', () => {
        expect(getFilteredIndices(images, [
            { type: 'label', labelId: 'A' },
            { type: 'operator', operator: 'AND' },
            tagCriteria('Patho'),
        ])).toEqual([0]);

        expect(getFilteredIndices(images, [
            { type: 'operator', operator: 'NOT' },
            tagCriteria('Patho'),
        ])).toEqual([1, 3]);
    });

    it('should keep a class and a tag sharing a name apart', () => {
        const imagesSharingName = [
            createImageData('image-0', ['Patho']),
            withTags(createImageData('image-1', []), ['Patho']),
        ];

        expect(getFilteredIndices(imagesSharingName, [{ type: 'label', labelId: 'Patho' }])).toEqual([0]);
        expect(getFilteredIndices(imagesSharingName, [tagCriteria('Patho')])).toEqual([1]);
    });

    it('should not count tags as other classes', () => {
        expect(getFilteredIndices(images, [
            { type: 'label', labelId: 'A' },
            { type: 'operator', operator: 'AND' },
            { type: 'operator', operator: 'NOT' },
            { type: 'otherLabels' },
        ])).toEqual([0, 1]);
    });

    it('should not consider an image with only tags as labeled', () => {
        const taggedImage = withTags(createImageData('image-0', []), ['Patho']);

        expect(ImageFilterUtil.isImageLabeled(taggedImage, LabelType.POLYGON)).toBe(false);
        expect(ImageFilterUtil.isImageLabeled(taggedImage, LabelType.IMAGE_RECOGNITION)).toBe(false);
    });

    it('should freeze the images matching a tag', () => {
        expect(ImageFilterUtil.getImageClassCriteriaSnapshot(images, [tagCriteria('TGA')])).toEqual(['image-2']);
    });

    it('should rename and drop tag criteria in a single pass', () => {
        const criteria: ImageClassCriteria[] = [
            tagCriteria('A'),
            { type: 'operator', operator: 'OR' },
            tagCriteria('B'),
        ];
        const swappedIds = new Map<string, string | null>([
            [TagUtil.getTagFilterTokenId('A'), TagUtil.getTagFilterTokenId('B')],
            [TagUtil.getTagFilterTokenId('B'), TagUtil.getTagFilterTokenId('A')],
        ]);
        const renamedOverDeletedIds = new Map<string, string | null>([
            [TagUtil.getTagFilterTokenId('A'), TagUtil.getTagFilterTokenId('B')],
            [TagUtil.getTagFilterTokenId('B'), null],
        ]);

        expect(ImageFilterUtil.remapLabelsInImageClassCriteria(criteria, swappedIds)).toEqual([
            tagCriteria('B'),
            { type: 'operator', operator: 'OR' },
            tagCriteria('A'),
        ]);
        expect(ImageFilterUtil.remapLabelsInImageClassCriteria([tagCriteria('A')], renamedOverDeletedIds))
            .toEqual([tagCriteria('B')]);
        expect(ImageFilterUtil.remapLabelsInImageClassCriteria(criteria, new Map([['C', null]])))
            .toBeNull();
    });
});

describe('ImageFilterUtil sorting by patient', () => {
    const createNamedImage = (id: string, fileName: string): ImageData => ({
        ...createImageData(id, []),
        fileData: new File([''], fileName, { type: 'image/jpeg' }),
    });

    it('should read the patient from the file name', () => {
        expect(ImageFilterUtil.getPatientKey('E0124_IMG_20200629_2_80.mp4_00191.jpg'))
            .toEqual('E0124_IMG_20200629_2_80');
        expect(ImageFilterUtil.getPatientKey('E0125_IMG_20200817_2_68.jpg'))
            .toEqual('E0125_IMG_20200817_2_68');
        expect(ImageFilterUtil.getPatientKey('MCS2020.XX.XX-Quarello_view_D.quality_good.dev_physio.00003088.jpg'))
            .toEqual('MCS2020.XX.XX-Quarello_view_D.quality_good.dev_physio');
        expect(ImageFilterUtil.getPatientKey('MCS2020.XX.XX-Quarello_view_D.quality_good.dev_physio.00003160.jpg'))
            .toEqual('MCS2020.XX.XX-Quarello_view_D.quality_good.dev_physio');
        expect(ImageFilterUtil.getPatientKey('E0007_IMG_20210101_1_2.MOV_00012.jpg'))
            .toEqual('E0007_IMG_20210101_1_2');
        expect(ImageFilterUtil.getPatientKey('J12_dvr_3_4.mp4_000422_split1.jpg'))
            .toEqual('J12_dvr_3_4');
        expect(ImageFilterUtil.getPatientKey('J12_dvr_3_4.mp4_000422_split2.jpg'))
            .toEqual('J12_dvr_3_4');
        expect(ImageFilterUtil.getPatientKey('T1598_1_00-f3.png')).toEqual('T1598_1_00-f3');
        expect(ImageFilterUtil.getPatientKey('')).toEqual('');
    });

    const images = [
        createNamedImage('image-0', 'E0125_IMG_20200817_2_68.jpg'),
        createNamedImage('image-1', 'E0124_IMG_20200629_2_80.mp4_00200.jpg'),
        createNamedImage('image-2', 'MCS2020.XX.XX-Quarello_view_D.quality_good.dev_physio.00003160.jpg'),
        createNamedImage('image-3', 'E0124_IMG_20200629_2_80.mp4_00191.jpg'),
        createNamedImage('image-4', 'MCS2020.XX.XX-Quarello_view_D.quality_good.dev_physio.00003088.jpg'),
        createNamedImage('image-5', 'E0124_IMG_20200629_2_80.mp4_01000.jpg'),
    ];

    it('should order the patients alphabetically and their frames by number', () => {
        expect(ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, {
            sortMode: ImageSortMode.BY_PATIENT,
        })).toEqual([3, 1, 5, 0, 4, 2]);
    });

    it('should group the ordered images by patient', () => {
        expect(ImageFilterUtil.getPatientGroups(images, [3, 1, 5, 0, 4, 2])).toEqual([
            { start: 0, patient: 'E0124_IMG_20200629_2_80', count: 3 },
            { start: 3, patient: 'E0125_IMG_20200817_2_68', count: 1 },
            { start: 4, patient: 'MCS2020.XX.XX-Quarello_view_D.quality_good.dev_physio', count: 2 },
        ]);
        expect(ImageFilterUtil.getPatientGroups(images, [])).toEqual([]);
    });

    it('should only group the images left by the filters', () => {
        const filtered = ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, {
            sortMode: ImageSortMode.BY_PATIENT,
            searchText: 'E0124',
        });
        expect(filtered).toEqual([3, 1, 5]);
        expect(ImageFilterUtil.getPatientGroups(images, filtered)).toEqual([
            { start: 0, patient: 'E0124_IMG_20200629_2_80', count: 3 },
        ]);
    });
});

describe('ImageFilterUtil filter cache', () => {
    const images = [
        createImageData('image-0', ['label-a']),
        createImageData('image-1', []),
    ];

    it('should give back the same list for the same inputs', () => {
        const first = ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, { lockedImageSortOrderIds: [] });
        const second = ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, { lockedImageSortOrderIds: [] });
        expect(second).toBe(first);
    });

    it('should compute again when the images or the options change', () => {
        const all = ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, { searchText: '' });
        expect(ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, { searchText: 'image-1' }))
            .toEqual([1]);

        const updatedImages = [images[0], createImageData('image-2', [])];
        expect(ImageFilterUtil.getFilteredImageIndices(updatedImages, LabelType.RECT, { searchText: 'image-2' }))
            .toEqual([1]);
        expect(ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, { searchText: '' })).toBe(all);
    });
});

describe('ImageFilterUtil patient order', () => {
    const createNamedImage = (id: string, fileName: string): ImageData => ({
        ...createImageData(id, []),
        fileData: new File([''], fileName, { type: 'image/jpeg' }),
    });

    it('should compare numbers by value and ignore case', () => {
        const images = [
            createNamedImage('image-0', 'e10.mp4_2.jpg'),
            createNamedImage('image-1', 'E9.mp4_10.jpg'),
            createNamedImage('image-2', 'E9.mp4_9.jpg'),
            createNamedImage('image-3', 'b1.jpg'),
        ];
        expect(ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, {
            sortMode: ImageSortMode.BY_PATIENT,
        })).toEqual([3, 2, 1, 0]);
    });

    it('should keep apart patients written alike but for case', () => {
        const images = [
            createNamedImage('image-0', 'abc.mp4_2.jpg'),
            createNamedImage('image-1', 'ABC.mp4_1.jpg'),
            createNamedImage('image-2', 'abc.mp4_1.jpg'),
            createNamedImage('image-3', 'ABC.mp4_2.jpg'),
        ];
        const sorted = ImageFilterUtil.getFilteredImageIndices(images, LabelType.RECT, {
            sortMode: ImageSortMode.BY_PATIENT,
        });
        expect(ImageFilterUtil.getPatientGroups(images, sorted).map((group) => group.count)).toEqual([2, 2]);
    });
});

describe('ImageFilterUtil tag filter', () => {
    const withTags = (image: ImageData, tags: string[]): ImageData => ({ ...image, tags });
    const images = [
        withTags(createImageData('image-0', []), ['good']),
        createImageData('image-1', []),
        withTags(createImageData('image-2', []), []),
        withTags(createImageData('image-3', ['A']), ['bad', 'blurry']),
    ];
    const filter = (tagFilter, filterMode = ImageFilterMode.ALL) =>
        ImageFilterUtil.getFilteredImageIndices(images, LabelType.IMAGE_RECOGNITION, { filterMode, tagFilter });

    it('keeps every image without a tag filter or on All', () => {
        expect(ImageFilterUtil.getFilteredImageIndices(images, LabelType.IMAGE_RECOGNITION, {})).toEqual([0, 1, 2, 3]);
        expect(filter({ mode: ImageTagFilterMode.ALL, untaggedLocked: false, lockedUntaggedImageIds: [] }))
            .toEqual([0, 1, 2, 3]);
    });

    it('splits tagged and untagged images', () => {
        expect(filter({ mode: ImageTagFilterMode.TAGGED, untaggedLocked: false, lockedUntaggedImageIds: [] }))
            .toEqual([0, 3]);
        expect(filter({ mode: ImageTagFilterMode.UNTAGGED, untaggedLocked: false, lockedUntaggedImageIds: [] }))
            .toEqual([1, 2]);
    });

    it('keeps the images untagged when the lock closed, tagged since or not', () => {
        expect(ImageFilterUtil.getUntaggedImageIds(images)).toEqual(['image-1', 'image-2']);
        expect(filter({ mode: ImageTagFilterMode.UNTAGGED, untaggedLocked: true, lockedUntaggedImageIds: ['image-0', 'image-2'] }))
            .toEqual([0, 2]);
    });

    it('combines with the labeled filter', () => {
        expect(filter({ mode: ImageTagFilterMode.TAGGED, untaggedLocked: false, lockedUntaggedImageIds: [] }, ImageFilterMode.UNLABELED))
            .toEqual([0]);
    });
});
