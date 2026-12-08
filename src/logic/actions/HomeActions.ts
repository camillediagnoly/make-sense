import { store } from '../../index';
import {
    updateActiveImageIndex,
    updateActiveLabelId,
    updateHighlightedLabelId,
    updateImageData,
} from '../../store/labels/actionCreators';
import { updateActivePopupType, updateProjectData } from '../../store/general/actionCreators';
import { PopupWindowType } from '../../data/enums/PopupWindowType';
import { LocalImageDirectoryRegistry } from '../imageRepository/LocalImageDirectoryRegistry';

export class HomeActions {
    // The home button always asks first: going back closes the images and their annotations
    public static onHomeClick(): void {
        store.dispatch(updateActivePopupType(PopupWindowType.GO_HOME));
    }

    // Back to the drop page, closing the images only: the label names and their colors, the tags,
    // the annotation mode, the project name and the export folder stay for the next images
    public static goHome(): void {
        store.dispatch(updateActiveLabelId(null));
        store.dispatch(updateHighlightedLabelId(null));
        store.dispatch(updateActiveImageIndex(null));
        store.dispatch(updateImageData([]));
        store.dispatch(updateProjectData({ ...store.getState().general.projectData, type: null }));
        LocalImageDirectoryRegistry.clear();
    }
}
