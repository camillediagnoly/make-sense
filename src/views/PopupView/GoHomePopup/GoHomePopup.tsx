import React from 'react';
import './GoHomePopup.scss';
import { GenericYesNoPopup } from '../GenericYesNoPopup/GenericYesNoPopup';
import { PopupActions } from '../../../logic/actions/PopupActions';
import { HomeActions } from '../../../logic/actions/HomeActions';
import { AnnotationExportActions } from '../../../logic/actions/AnnotationExportActions';

// Opened by the home button, before closing the images
const GoHomePopup: React.FC = () => {
    const exportThenLeave = () => {
        AnnotationExportActions.exportAnnotations();
        PopupActions.close();
        HomeActions.goHome();
    };

    const leaveWithoutExporting = () => {
        PopupActions.close();
        HomeActions.goHome();
    };

    const renderContent = () => <div className='GoHomePopupContent'>
        <p>Going back to the start page closes the images and their annotations.</p>
        <p>Annotations you have <b>not exported</b> will be lost.</p>
        <p className='Secondary'>Your labels, tags and settings are kept for the next images.</p>
    </div>;

    return <GenericYesNoPopup
        title={'Back to the start page'}
        renderContent={renderContent}
        acceptLabel={'Export, then go back'}
        onAccept={exportThenLeave}
        extraActionLabel={'Go back without exporting'}
        onExtraAction={leaveWithoutExporting}
        extraActionButtonClassName={'danger'}
        rejectLabel={'Stay'}
        onReject={PopupActions.close}
    />;
};

export default GoHomePopup;
