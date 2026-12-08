import { ISize } from "../../interfaces/ISize";
import { Action } from "../Actions";
import { PopupWindowType } from "../../data/enums/PopupWindowType";
import { CustomCursorStyle } from "../../data/enums/CustomCursorStyle";
import { ContextType } from "../../data/enums/ContextType";
import { ProjectType } from "../../data/enums/ProjectType";
import { ImageFilterMode } from "../../data/enums/ImageFilterMode";
import { ImageSortMode } from "../../data/enums/ImageSortMode";
import { ImageTagFilterMode } from "../../data/enums/ImageTagFilterMode";
import { MeasurementFunctionByName } from "../../data/measurements/MeasurementFunctionData";

export type ProjectData = {
    type: ProjectType;
    name: string;
};

export type ShortcutItem = {
    id: string;
    name: string;
    keyCombo: string[];
    defaultKeyCombo: string[];
	description?: string;
}

export type ClassSanityCheckRule = {
    labelName: string;
    allowedCounts: number[];
};

export type ClassSanityCheckSettings = {
    enabled: boolean;
    simultaneous: boolean;
    rules: ClassSanityCheckRule[];
};

export type ImageClassBooleanOperator = 'AND' | 'OR' | 'NOT';
export type ImageClassParenthesis = '(' | ')';

export type ImageClassExpressionCriteria =
    | {
        id?: string;
        type: 'label';
        labelId: string;
    }
    | {
        id?: string;
        type: 'otherLabels';
    }
    | {
        id?: string;
        type: 'operator';
        operator: ImageClassBooleanOperator;
    }
    | {
        id?: string;
        type: 'parenthesis';
        value: ImageClassParenthesis;
    };

export type LegacyImageClassCriteriaMode = 'include' | 'exclude';
export type LegacyImageClassCriteriaOperator = 'and' | 'or';

export type LegacyImageClassCriteria = {
    labelId: string;
    mode: LegacyImageClassCriteriaMode;
    operator: LegacyImageClassCriteriaOperator;
}

export type ImageClassCriteria = ImageClassExpressionCriteria | LegacyImageClassCriteria;

export type GeneralState = {
    windowSize: ISize;
    activePopupType: PopupWindowType;
    customCursorStyle: CustomCursorStyle;
    preventCustomCursor: boolean;
    imageDragMode: boolean;
    crossHairVisible: boolean;
    fixedZoom: boolean;
    ellipseDraw: boolean;
    movingAnnotation: boolean;
    enablePerClassColoration: boolean;
    activeContext: ContextType;
    projectData: ProjectData;
    zoom: number;
    keyboardShortcuts: ShortcutItem[];
    polygonLassoMode: boolean;
    polygonLassoTargetVertexCount: number;
    lineKeypointMode: boolean;
    imageListFilterMode: ImageFilterMode;
    imageListSearchText: string;
    imageListSortMode: ImageSortMode;
    imageListSortOrderLocked: boolean;
    lockedImageSortOrderIds: string[];
    keepLabeledInUnlabeled: boolean;
    keptUnlabeledImageIds: string[];
    imageListTagFilter: ImageListTagFilter;
    imageClassCriteria: ImageClassCriteria[];
    imageClassCriteriaLocked: boolean;
    lockedImageClassCriteriaImageIds: string[];
    classSanityCheckSettings: ClassSanityCheckSettings;
    classSanityCheckViolationImageIds: string[];
    classSanityCheckReviewMode: boolean;
    measurementFunctionByName: MeasurementFunctionByName;
};

interface UpdateProjectData {
    type: typeof Action.UPDATE_PROJECT_DATA;
    payload: {
        projectData: ProjectData;
    };
}

interface UpdateWindowSize {
    type: typeof Action.UPDATE_WINDOW_SIZE;
    payload: {
        windowSize: ISize;
    };
}

interface UpdateActivePopupType {
    type: typeof Action.UPDATE_ACTIVE_POPUP_TYPE;
    payload: {
        activePopupType: PopupWindowType;
    };
}

interface UpdateCustomCursorStyle {
    type: typeof Action.UPDATE_CUSTOM_CURSOR_STYLE;
    payload: {
        customCursorStyle: CustomCursorStyle;
    };
}

interface UpdateActiveContext {
    type: typeof Action.UPDATE_CONTEXT;
    payload: {
        activeContext: ContextType;
    };
}

interface UpdatePreventCustomCursorStatus {
    type: typeof Action.UPDATE_PREVENT_CUSTOM_CURSOR_STATUS;
    payload: {
        preventCustomCursor: boolean;
    };
}

interface UpdateImageDragModeStatus {
    type: typeof Action.UPDATE_IMAGE_DRAG_MODE_STATUS;
    payload: {
        imageDragMode: boolean;
    };
}

interface UpdateCrossHairVisibleStatus {
    type: typeof Action.UPDATE_CROSS_HAIR_VISIBLE_STATUS;
    payload: {
        crossHairVisible: boolean;
    };
}

interface UpdateFixedZoomStatus {
    type: typeof Action.UPDATE_FIXED_ZOOM;
    payload: {
        fixedZoom: boolean;
    };
}

interface UpdateEllipseDrawStatus {
    type: typeof Action.UPDATE_ELLIPSE_DRAW_STATUS;
    payload: {
        ellipseDraw: boolean;
    };
}

interface UpdateMovingAnnotationStatus {
    type: typeof Action.UPDATE_MOVING_ANNOTATION_STATUS;
    payload: {
        movingAnnotation: boolean;
    };
}
interface UpdateZoom {
    type: typeof Action.UPDATE_ZOOM;
    payload: {
        zoom: number;
    };
}

interface UpdatePerClassColoration {
    type: typeof Action.UPDATE_ENABLE_PER_CLASS_COLORATION_STATUS;
    payload: {
        enablePerClassColoration: boolean;
    };
}

interface UpdatePolygonDrawMode {
    type: typeof Action.UPDATE_POLYGON_DRAW_MODE;
    payload: {
        polygonLassoMode: boolean;
    };
}

interface UpdatePolygonLassoTargetVertexCount {
    type: typeof Action.UPDATE_POLYGON_LASSO_TARGET_VERTEX_COUNT;
    payload: {
        polygonLassoTargetVertexCount: number;
    };
}

interface UpdateLineKeypointMode {
    type: typeof Action.UPDATE_LINE_KEYPOINT_MODE;
    payload: {
        lineKeypointMode: boolean;
    };
}

interface UpdateImageListFilterMode {
    type: typeof Action.UPDATE_IMAGE_LIST_FILTER_MODE;
    payload: {
        imageListFilterMode: ImageFilterMode;
    };
}

interface UpdateImageListSearchText {
    type: typeof Action.UPDATE_IMAGE_LIST_SEARCH_TEXT;
    payload: {
        imageListSearchText: string;
    };
}

interface UpdateImageListSortMode {
    type: typeof Action.UPDATE_IMAGE_LIST_SORT_MODE;
    payload: {
        imageListSortMode: ImageSortMode;
    };
}

interface UpdateImageListSortOrderLock {
    type: typeof Action.UPDATE_IMAGE_LIST_SORT_ORDER_LOCK;
    payload: {
        imageListSortOrderLocked: boolean;
        lockedImageSortOrderIds: string[];
    };
}

// The All / Tagged / Untagged row of the image list, on top of the All / Labeled / Unlabeled one.
// While untaggedLocked, Untagged keeps the images that were untagged when the lock closed
// (lockedUntaggedImageIds): tagging one does not drop it, so a second tag cannot land on the next.
export interface ImageListTagFilter {
    mode: ImageTagFilterMode;
    untaggedLocked: boolean;
    lockedUntaggedImageIds: string[];
}

interface UpdateImageListTagFilter {
    type: typeof Action.UPDATE_IMAGE_LIST_TAG_FILTER;
    payload: {
        imageListTagFilter: ImageListTagFilter;
    };
}

interface UpdateKeepLabeledInUnlabeled {
    type: typeof Action.UPDATE_KEEP_LABELED_IN_UNLABELED;
    payload: {
        keepLabeledInUnlabeled: boolean;
        keptUnlabeledImageIds: string[];
    };
}

interface UpdateImageClassCriteria {
    type: typeof Action.UPDATE_IMAGE_CLASS_CRITERIA;
    payload: {
        imageClassCriteria: ImageClassCriteria[];
    };
}

interface UpdateImageClassCriteriaLock {
    type: typeof Action.UPDATE_IMAGE_CLASS_CRITERIA_LOCK;
    payload: {
        imageClassCriteriaLocked: boolean;
        lockedImageClassCriteriaImageIds: string[];
    };
}

interface UpdateClassSanityCheckSettings {
    type: typeof Action.UPDATE_CLASS_SANITY_CHECK_SETTINGS;
    payload: {
        classSanityCheckSettings: ClassSanityCheckSettings;
    };
}

interface UpdateClassSanityCheckViolationImageIds {
    type: typeof Action.UPDATE_CLASS_SANITY_CHECK_VIOLATION_IMAGE_IDS;
    payload: {
        classSanityCheckViolationImageIds: string[];
    };
}

interface UpdateClassSanityCheckReviewMode {
    type: typeof Action.UPDATE_CLASS_SANITY_CHECK_REVIEW_MODE;
    payload: {
        classSanityCheckReviewMode: boolean;
    };
}

interface UpdateMeasurementFunctions {
    type: typeof Action.UPDATE_MEASUREMENT_FUNCTIONS;
    payload: {
        measurementFunctionByName: MeasurementFunctionByName;
    };
}

interface UpdateKeyboardShortcuts {
    type: typeof Action.UPDATE_KEYBOARD_SHORTCUTS;
    payload: {
        keyboardShortcuts: ShortcutItem[];
    }
}

interface UpdateKeyboardShortcut {
    type: typeof Action.UPDATE_KEYBOARD_SHORTCUT;
    payload: {
        id: string;
        keyCombo: string[];
    }
}

export interface ResetKeyboardShortcutAction {
    type: Action.RESET_KEYBOARD_SHORTCUT;
    payload: {
        id: string;
    };
}

export type GeneralActionTypes =
    | UpdateProjectData
    | UpdateWindowSize
    | UpdateActivePopupType
    | UpdateCustomCursorStyle
    | UpdateActiveContext
    | UpdatePreventCustomCursorStatus
    | UpdateImageDragModeStatus
    | UpdateCrossHairVisibleStatus
    | UpdateEllipseDrawStatus
    | UpdateMovingAnnotationStatus
    | UpdateFixedZoomStatus
    | UpdateZoom
    | UpdatePerClassColoration
    | UpdateKeyboardShortcuts
    | UpdateKeyboardShortcut
    | ResetKeyboardShortcutAction
    | UpdatePolygonDrawMode
    | UpdatePolygonLassoTargetVertexCount
    | UpdateLineKeypointMode
    | UpdateImageListFilterMode
    | UpdateImageListSearchText
    | UpdateImageListSortMode
    | UpdateImageListSortOrderLock
    | UpdateKeepLabeledInUnlabeled
    | UpdateImageListTagFilter
    | UpdateImageClassCriteria
    | UpdateImageClassCriteriaLock
    | UpdateClassSanityCheckSettings
    | UpdateClassSanityCheckViolationImageIds
    | UpdateClassSanityCheckReviewMode
    | UpdateMeasurementFunctions;
