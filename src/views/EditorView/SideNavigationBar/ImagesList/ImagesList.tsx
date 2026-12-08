import React from 'react';
import {connect} from "react-redux";
import {LabelType} from "../../../../data/enums/LabelType";
import {ISize} from "../../../../interfaces/ISize";
import {AppState} from "../../../../store";
import {ImageData} from "../../../../store/labels/types";
import {VirtualList} from "../../../Common/VirtualList/VirtualList";
import ImagePreview from "../ImagePreview/ImagePreview";
import './ImagesList.scss';
import {ContextManager} from "../../../../logic/context/ContextManager";
import {ContextType} from "../../../../data/enums/ContextType";
import {ImageActions} from "../../../../logic/actions/ImageActions";
import {EventType} from "../../../../data/enums/EventType";
import {ImageFilterMode} from "../../../../data/enums/ImageFilterMode";
import {ImageSortMode} from "../../../../data/enums/ImageSortMode";
import {ImageTagFilterMode} from "../../../../data/enums/ImageTagFilterMode";
import {ImageFilterUtil, ImagePatientGroup} from "../../../../utils/ImageFilterUtil";
import {
    updateImageListFilterMode,
    updateImageListTagFilter,
    updateImageListSearchText,
    updateImageListSortMode,
    updateImageListSortOrderLock,
    updateKeepLabeledInUnlabeled
} from "../../../../store/general/actionCreators";
import {ImageClassCriteria, ImageListTagFilter} from "../../../../store/general/types";

interface IProps {
    activeImageIndex: number | null;
    imagesData: ImageData[];
    activeLabelType: LabelType;
    filterMode: ImageFilterMode;
    searchText: string;
    sortMode: ImageSortMode;
    sortOrderLocked: boolean;
    lockedImageSortOrderIds: string[];
    keepLabeledInUnlabeled: boolean;
    keptUnlabeledImageIds: string[];
    tagFilter: ImageListTagFilter;
    imageClassCriteria: ImageClassCriteria[];
    imageClassCriteriaLocked: boolean;
    lockedImageClassCriteriaImageIds: string[];
    classSanityCheckViolationImageIds: string[];
    classSanityCheckReviewMode: boolean;
    updateImageListFilterModeAction: (filterMode: ImageFilterMode) => any;
    updateImageListSearchTextAction: (searchText: string) => any;
    updateImageListSortModeAction: (sortMode: ImageSortMode) => any;
    updateImageListSortOrderLockAction: (
        sortOrderLocked: boolean,
        lockedImageSortOrderIds?: string[]
    ) => any;
    updateKeepLabeledInUnlabeledAction: (
        keepLabeledInUnlabeled: boolean,
        keptUnlabeledImageIds?: string[]
    ) => any;
    updateImageListTagFilterAction: (tagFilter: ImageListTagFilter) => any;
}

const PATIENT_HEADER_HEIGHT_PX = 26;
const DATE_SORT_MODES: ImageSortMode[] = [ImageSortMode.MODIFIED_DATE_ASC, ImageSortMode.MODIFIED_DATE_DESC];

interface IState {
    size: ISize;
    key: number;
}

class ImagesList extends React.Component<IProps, IState> {
    private imagesListRef: HTMLDivElement;
    private controlsRef: HTMLDivElement;
    private lastFilteredIndices: number[];
    // The list drawn by the last render: the thumbnails read it rather than filtering and sorting
    // the whole list again for each of them, on every scroll frame.
    private renderedFilteredIndices: number[] = [];
    private patientGroupsCache: {filteredIndices: number[], groups: ImagePatientGroup[]} | null = null;

    constructor(props) {
        super(props);

        this.state = {
            size: null,
            key: 0,
        }

        this.lastFilteredIndices = this.getFilteredImagesFromProps(props);
    }

    public componentDidMount(): void {
        this.updateListSize();
        window.addEventListener(EventType.RESIZE, this.updateListSize);
    }

    public componentWillUnmount(): void {
        window.removeEventListener(EventType.RESIZE, this.updateListSize);
    }

    private updateListSize = () => {
        if (!this.imagesListRef)
            return;

        const listBoundingBox = this.imagesListRef.getBoundingClientRect();
        const controlsHeight = this.controlsRef
            ? this.controlsRef.getBoundingClientRect().height
            : 0;
        this.setState({
            size: {
                width: listBoundingBox.width,
                height: Math.max(listBoundingBox.height - controlsHeight, 0)
            }
        })
    };

    private isImageChecked = (index:number): boolean => {
        const imageData = this.props.imagesData[index];
        return ImageFilterUtil.isImageLabeled(imageData, this.props.activeLabelType);
    };

    private getFilteredImagesFromProps = (props: IProps): number[] => {
        const {
            imagesData,
            activeLabelType,
            filterMode,
            searchText,
            sortMode,
            sortOrderLocked,
            lockedImageSortOrderIds,
            keepLabeledInUnlabeled,
            keptUnlabeledImageIds,
            tagFilter,
            imageClassCriteria,
            imageClassCriteriaLocked,
            lockedImageClassCriteriaImageIds,
            classSanityCheckViolationImageIds,
            classSanityCheckReviewMode,
        } = props;

        const filteredIndices = ImageFilterUtil.getFilteredImageIndices(imagesData, activeLabelType, {
            filterMode,
            searchText,
            classCriteria: imageClassCriteria,
            classCriteriaLocked: imageClassCriteriaLocked,
            lockedClassCriteriaImageIds: lockedImageClassCriteriaImageIds,
            keepLabeledInUnlabeled,
            keptUnlabeledImageIds,
            tagFilter,
            sortMode,
            lockedImageSortOrderIds: sortOrderLocked ? lockedImageSortOrderIds : [],
        });

        if (!classSanityCheckReviewMode || classSanityCheckViolationImageIds.length === 0) {
            return filteredIndices;
        }

        const filteredIndexByImageId = new Map<string, number>();
        filteredIndices.forEach((index: number) => {
            filteredIndexByImageId.set(imagesData[index].id, index);
        });

        const orderedViolationIndices = classSanityCheckViolationImageIds
            .map((imageId: string) => filteredIndexByImageId.get(imageId))
            .filter((index): index is number => index !== undefined);
        const violationImageIds = new Set(classSanityCheckViolationImageIds);

        return [
            ...orderedViolationIndices,
            ...filteredIndices.filter((index: number) =>
                !violationImageIds.has(imagesData[index].id)
            ),
        ];
    };

    private getFilteredImages = (): number[] => {
        return this.getFilteredImagesFromProps(this.props);
    };

    private getScrollToIndex = (filteredIndices: number[]): number => {
        const {activeImageIndex} = this.props;
        if (activeImageIndex === null || filteredIndices.length === 0) {
            return 0;
        }

        const activeFilteredIndex = filteredIndices.indexOf(activeImageIndex);
        if (activeFilteredIndex !== -1) {
            return activeFilteredIndex;
        }

        const nextFilteredIndex = ImageFilterUtil.findNextOrderedPosition(
            this.props.imagesData,
            filteredIndices,
            activeImageIndex,
            this.props.sortMode,
            this.props.sortOrderLocked ? this.props.lockedImageSortOrderIds : []
        );
        return nextFilteredIndex !== -1
            ? nextFilteredIndex
            : filteredIndices.length - 1;
    };

    private onClickHandler = (index: number) => {
        ImageActions.getImageByIndex(index)
    };

    private haveFiltersChanged = (prevProps: IProps): boolean => {
        return (
            prevProps.activeLabelType !== this.props.activeLabelType ||
            prevProps.searchText !== this.props.searchText ||
            prevProps.sortMode !== this.props.sortMode ||
            prevProps.sortOrderLocked !== this.props.sortOrderLocked ||
            prevProps.lockedImageSortOrderIds !== this.props.lockedImageSortOrderIds ||
            prevProps.filterMode !== this.props.filterMode ||
            prevProps.keepLabeledInUnlabeled !== this.props.keepLabeledInUnlabeled ||
            prevProps.keptUnlabeledImageIds !== this.props.keptUnlabeledImageIds ||
            prevProps.tagFilter !== this.props.tagFilter ||
            prevProps.imageClassCriteria !== this.props.imageClassCriteria ||
            prevProps.imageClassCriteriaLocked !== this.props.imageClassCriteriaLocked ||
            prevProps.lockedImageClassCriteriaImageIds !== this.props.lockedImageClassCriteriaImageIds
        );
    };

    componentDidUpdate(prevProps: IProps) {
        const filterChanged = this.haveFiltersChanged(prevProps);

        const currentFilteredIndices = this.getFilteredImages();
        const filteredImagesChanged =
            this.lastFilteredIndices !== currentFilteredIndices && (
                this.lastFilteredIndices.length !== currentFilteredIndices.length ||
                this.lastFilteredIndices.some((value, index) => value !== currentFilteredIndices[index])
            );

        if (filterChanged || filteredImagesChanged) {
            ImageActions.syncActiveImageWithFilters();
            this.setState((state) => ({ key: state.key + 1 }));
            this.updateListSize();
        }

        this.lastFilteredIndices = currentFilteredIndices;
    }

    // The patient groups of the list, shown as section headers - only when sorting by patient,
    // and not while reviewing class sanity check violations, which go first whatever their patient.
    private getPatientGroups = (filteredIndices: number[]): ImagePatientGroup[] => {
        const {sortMode, classSanityCheckReviewMode, classSanityCheckViolationImageIds} = this.props;
        const isReviewingViolations =
            classSanityCheckReviewMode && classSanityCheckViolationImageIds.length > 0;
        if (sortMode !== ImageSortMode.BY_PATIENT || isReviewingViolations) {
            return [];
        }
        if (this.patientGroupsCache?.filteredIndices !== filteredIndices) {
            this.patientGroupsCache = {
                filteredIndices,
                groups: ImageFilterUtil.getPatientGroups(this.props.imagesData, filteredIndices),
            };
        }
        return this.patientGroupsCache.groups;
    };

    private renderPatientHeader = (group: ImagePatientGroup, style: React.CSSProperties) => {
        const frameLabel = group.count === 1 ? 'frame' : 'frames';
        return <div
            key={`patient-${group.start}`}
            className="PatientHeader"
            style={style}
            title={`${group.patient} - ${group.count} ${frameLabel}`}
        >
            <span className="PatientName">{group.patient}</span>
            <span className="PatientCount">{group.count}</span>
        </div>
    };

    private renderImagePreview = (index: number, isScrolling: boolean, isVisible: boolean, style: React.CSSProperties) => {
        const actualIndex = this.renderedFilteredIndices[index];

        return <ImagePreview
            key={actualIndex}
            style={style}
            size={{width: 140, height: 112}}
            isScrolling={isScrolling}
            isChecked={this.isImageChecked(actualIndex)}
            isInvalid={this.props.classSanityCheckViolationImageIds.includes(this.props.imagesData[actualIndex].id)}
            imageData={this.props.imagesData[actualIndex]}
            onClick={() => this.onClickHandler(actualIndex)}
            isSelected={this.props.activeImageIndex === actualIndex}
        />
    };

    private handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        this.props.updateImageListSearchTextAction(e.target.value);
    };

    private handleSortModeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        this.props.updateImageListSortModeAction(e.target.value as ImageSortMode);
        // the focused select would keep the keys (shortcuts are off while it has the focus)
        e.target.blur();
    };

    private toggleSortOrderLock = () => {
        if (this.props.sortOrderLocked) {
            this.props.updateImageListSortOrderLockAction(false);
            return;
        }

        const { imagesData, sortMode } = this.props;
        this.props.updateImageListSortOrderLockAction(
            true,
            ImageFilterUtil.getImageSortOrderSnapshot(imagesData, sortMode)
        );
    };

    private setFilterMode = (filterMode: ImageFilterMode) => {
        this.props.updateImageListFilterModeAction(filterMode);
    };

    private toggleKeepLabeledInUnlabeled = () => {
        if (this.props.keepLabeledInUnlabeled) {
            this.props.updateKeepLabeledInUnlabeledAction(false);
            return;
        }

        const {
            imagesData,
            activeLabelType,
            searchText,
            imageClassCriteria,
            imageClassCriteriaLocked,
            lockedImageClassCriteriaImageIds,
        } = this.props;
        const keptUnlabeledImageIds: string[] = ImageFilterUtil.getFilteredImageIndices(
            imagesData,
            activeLabelType,
            {
                filterMode: ImageFilterMode.UNLABELED,
                searchText,
                classCriteria: imageClassCriteria,
                classCriteriaLocked: imageClassCriteriaLocked,
                lockedClassCriteriaImageIds: lockedImageClassCriteriaImageIds,
            }
        ).map((index: number) => imagesData[index].id);

        this.props.updateKeepLabeledInUnlabeledAction(true, keptUnlabeledImageIds);
    };

    // Untagged comes with its lock closed: tagging an image keeps it in the list (and active), so
    // the next tag shortcut cannot land on the next image.
    private setTagFilterMode = (mode: ImageTagFilterMode) => {
        if (mode === this.props.tagFilter.mode) {
            return;
        }
        const isUntagged = mode === ImageTagFilterMode.UNTAGGED;
        this.props.updateImageListTagFilterAction({
            mode,
            untaggedLocked: isUntagged,
            lockedUntaggedImageIds: isUntagged
                ? ImageFilterUtil.getUntaggedImageIds(this.props.imagesData)
                : [],
        });
    };

    private toggleUntaggedLock = () => {
        const {tagFilter, imagesData} = this.props;
        this.props.updateImageListTagFilterAction({
            ...tagFilter,
            untaggedLocked: !tagFilter.untaggedLocked,
            lockedUntaggedImageIds: tagFilter.untaggedLocked
                ? []
                : ImageFilterUtil.getUntaggedImageIds(imagesData),
        });
    };

    private renderTagFilterButtons = () => {
        const {tagFilter} = this.props;
        const isUntaggedActive = tagFilter.mode === ImageTagFilterMode.UNTAGGED;
        return (
            <div className="FilterButtons">
                <button
                    className={`FilterButton ${tagFilter.mode === ImageTagFilterMode.ALL ? 'active' : ''}`}
                    onClick={() => this.setTagFilterMode(ImageTagFilterMode.ALL)}
                    title="Images with or without tags"
                >
                    All
                </button>
                <button
                    className={`FilterButton ${tagFilter.mode === ImageTagFilterMode.TAGGED ? 'active' : ''}`}
                    onClick={() => this.setTagFilterMode(ImageTagFilterMode.TAGGED)}
                    title="Images with at least one tag"
                >
                    Tagged
                </button>
                <div className={`UnlabeledFilterControls ${isUntaggedActive ? 'with-lock' : ''}`}>
                    <button
                        className={`FilterButton ${isUntaggedActive ? 'active' : ''}`}
                        onClick={() => this.setTagFilterMode(ImageTagFilterMode.UNTAGGED)}
                        title="Images without any tag"
                    >
                        Untagged
                    </button>
                    {isUntaggedActive && (
                        <button
                            type="button"
                            className={`FreezeUnlabeledButton ${tagFilter.untaggedLocked ? 'locked' : 'unlocked'}`}
                            title={tagFilter.untaggedLocked ? 'Unfreeze Untagged list' : 'Freeze Untagged list'}
                            aria-label={tagFilter.untaggedLocked ? 'Unfreeze Untagged list' : 'Freeze Untagged list'}
                            aria-pressed={tagFilter.untaggedLocked}
                            onClick={this.toggleUntaggedLock}
                        >
                            <img
                                className="FreezeUnlabeledIcon"
                                src={tagFilter.untaggedLocked ? 'ico/lock-closed.svg' : 'ico/lock-open.svg'}
                                alt=""
                                aria-hidden="true"
                            />
                        </button>
                    )}
                </div>
            </div>
        );
    };

    private renderSearchAndFilter = () => {
        const {
            filterMode,
            searchText,
            sortMode,
            sortOrderLocked,
            keepLabeledInUnlabeled,
        } = this.props;
        // Only a date order can move by itself, so only it can be frozen
        const isDateSortActive = DATE_SORT_MODES.includes(sortMode);
        const isUnlabeledFilterActive = filterMode === ImageFilterMode.UNLABELED;
        return (
            <div className="ImagesListControls" ref={(ref) => this.controlsRef = ref}>
                <div className="SearchContainer">
                    <input
                        type="text"
                        className="SearchInput"
                        placeholder="Search images by name (comma separated list)..."
                        title="Enter one or more names, separated by commas"
                        value={searchText}
                        onChange={this.handleSearchChange}
                    />
                </div>
                <div className="SortContainer">
                    <span className="SortLabel">Sort</span>
                    <select
                        className="SortSelect"
                        value={sortMode}
                        onChange={this.handleSortModeChange}
                        aria-label="Sort images"
                    >
                        <option value={ImageSortMode.DEFAULT}>Import order</option>
                        <option value={ImageSortMode.MODIFIED_DATE_ASC}>Modified date - oldest first</option>
                        <option value={ImageSortMode.MODIFIED_DATE_DESC}>Modified date - newest first</option>
                        <option value={ImageSortMode.BY_PATIENT}>By patient</option>
                    </select>
                    {isDateSortActive && (
                        <button
                            type="button"
                            className={`FreezeSortOrderButton ${sortOrderLocked ? 'locked' : 'unlocked'}`}
                            title={sortOrderLocked ? 'Unfreeze image order' : 'Freeze image order'}
                            aria-label={sortOrderLocked ? 'Unfreeze image order' : 'Freeze image order'}
                            aria-pressed={sortOrderLocked}
                            onClick={this.toggleSortOrderLock}
                        >
                            <img
                                className="FreezeSortOrderIcon"
                                src={sortOrderLocked ? 'ico/lock-closed.svg' : 'ico/lock-open.svg'}
                                alt=""
                                aria-hidden="true"
                            />
                        </button>
                    )}
                </div>
                <div className="FilterButtons">
                    <button
                        className={`FilterButton ${filterMode === ImageFilterMode.ALL ? 'active' : ''}`}
                        onClick={() => this.setFilterMode(ImageFilterMode.ALL)}
                    >
                        All
                    </button>
                    <button
                        className={`FilterButton ${filterMode === ImageFilterMode.LABELED ? 'active' : ''}`}
                        onClick={() => this.setFilterMode(ImageFilterMode.LABELED)}
                    >
                        Labeled
                    </button>
                    <div className={`UnlabeledFilterControls ${isUnlabeledFilterActive ? 'with-lock' : ''}`}>
                        <button
                            className={`FilterButton ${isUnlabeledFilterActive ? 'active' : ''}`}
                            onClick={() => this.setFilterMode(ImageFilterMode.UNLABELED)}
                        >
                            Unlabeled
                        </button>
                        {isUnlabeledFilterActive && (
                            <button
                                type="button"
                                className={`FreezeUnlabeledButton ${keepLabeledInUnlabeled ? 'locked' : 'unlocked'}`}
                                title={keepLabeledInUnlabeled ? 'Unfreeze Unlabeled list' : 'Freeze Unlabeled list'}
                                aria-label={keepLabeledInUnlabeled ? 'Unfreeze Unlabeled list' : 'Freeze Unlabeled list'}
                                aria-pressed={keepLabeledInUnlabeled}
                                onClick={this.toggleKeepLabeledInUnlabeled}
                            >
                                <img
                                    className="FreezeUnlabeledIcon"
                                    src={keepLabeledInUnlabeled ? 'ico/lock-closed.svg' : 'ico/lock-open.svg'}
                                    alt=""
                                    aria-hidden="true"
                                />
                            </button>
                        )}
                    </div>
                </div>
                {this.renderTagFilterButtons()}
            </div>
        );
    };

    public render() {
        const { size, key } = this.state;
        const filteredIndices = this.getFilteredImages();
        this.renderedFilteredIndices = filteredIndices;
        const patientGroups = this.getPatientGroups(filteredIndices);

        return(
            <div
                className="ImagesList"
                ref={ref => this.imagesListRef = ref}
                onClick={() => ContextManager.switchCtx(ContextType.LEFT_NAVBAR)}
            >
                {this.renderSearchAndFilter()}
                {size && filteredIndices.length > 0 && (
                    <VirtualList
                        key={key}
                        size={size}
                        childSize={{width: 140, height: 112}}
                        childCount={filteredIndices.length}
                        childRender={this.renderImagePreview}
                        overScanHeight={200}
                        scrollToIndex={this.getScrollToIndex(filteredIndices)}
                        sectionStarts={patientGroups.map((group: ImagePatientGroup) => group.start)}
                        sectionHeaderHeight={PATIENT_HEADER_HEIGHT_PX}
                        sectionHeaderRender={(sectionIndex: number, style: React.CSSProperties) =>
                            this.renderPatientHeader(patientGroups[sectionIndex], style)}
                    />
                )}
                {filteredIndices.length === 0 && (
                    <div className="NoImagesFound">
                        No images match the current filters
                    </div>
                )}
            </div>
        )
    }
}

const mapStateToProps = (state: AppState) => ({
    activeImageIndex: state.labels.activeImageIndex,
    imagesData: state.labels.imagesData,
    activeLabelType: state.labels.activeLabelType,
    filterMode: state.general.imageListFilterMode,
    searchText: state.general.imageListSearchText,
    sortMode: state.general.imageListSortMode,
    sortOrderLocked: state.general.imageListSortOrderLocked,
    lockedImageSortOrderIds: state.general.lockedImageSortOrderIds,
    keepLabeledInUnlabeled: state.general.keepLabeledInUnlabeled,
    keptUnlabeledImageIds: state.general.keptUnlabeledImageIds,
    tagFilter: state.general.imageListTagFilter,
    imageClassCriteria: state.general.imageClassCriteria,
    imageClassCriteriaLocked: state.general.imageClassCriteriaLocked,
    lockedImageClassCriteriaImageIds: state.general.lockedImageClassCriteriaImageIds,
    classSanityCheckViolationImageIds: state.general.classSanityCheckViolationImageIds,
    classSanityCheckReviewMode: state.general.classSanityCheckReviewMode,
});

export default connect(
    mapStateToProps,
    {
        updateImageListFilterModeAction: updateImageListFilterMode,
        updateImageListSearchTextAction: updateImageListSearchText,
        updateImageListSortModeAction: updateImageListSortMode,
        updateImageListSortOrderLockAction: updateImageListSortOrderLock,
        updateKeepLabeledInUnlabeledAction: updateKeepLabeledInUnlabeled,
        updateImageListTagFilterAction: updateImageListTagFilter,
    }
)(ImagesList);
