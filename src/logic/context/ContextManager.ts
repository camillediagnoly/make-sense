import {ContextType} from "../../data/enums/ContextType";
import {HotKeyAction} from "../../data/HotKeyAction";
import {store} from "../../index";
import {updateActiveContext} from "../../store/general/actionCreators";
import {xor, isEmpty} from "lodash";
import {EditorContext} from "./EditorContext";
import {PopupContext} from "./PopupContext";
import {GeneralSelector} from "../../store/selectors/GeneralSelector";
import {EventType} from "../../data/enums/EventType";

// Input types that do not take typed text, so shortcuts keep working while they have the focus.
const NON_TEXT_INPUT_TYPES: string[] = [
    'button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit'
];

// Keys that switch a state on or off rather than being held down with the rest of a combo.
const LOCK_KEYS: string[] = ['CapsLock', 'NumLock', 'ScrollLock'];

export class ContextManager {
    private static activeCombo: string[] = [];
    // The keys each physical key (event.code) produced while held down. Letting go of Shift first
    // makes a key come up as another character than the one that went down ("1" goes down, "&"
    // comes up on an AZERTY keyboard), and that key would otherwise stay held, breaking every
    // later combo.
    private static keysByCode: Map<string, Set<string>> = new Map();
    private static actions: HotKeyAction[] = [];
    private static contextHistory: ContextType[] = [];

    public static getActiveCombo(): string[] {
        return ContextManager.activeCombo;
    }

    public static init(): void {
        window.addEventListener(EventType.KEY_DOWN, ContextManager.onDown);
        window.addEventListener(EventType.KEY_UP, ContextManager.onUp);
        window.addEventListener(EventType.FOCUS, ContextManager.onFocus);
    }

    public static switchCtx(context: ContextType): void {
        const activeCtx: ContextType = GeneralSelector.getActiveContext();

        if (activeCtx !== context) {
            ContextManager.contextHistory.push(activeCtx);
            ContextManager.updateCtx(context);
        }
    }

    private static updateCtx(context: ContextType): void {
        store.dispatch(updateActiveContext(context));
        switch (context) {
            // The side bars share the editor shortcuts: navigating, tagging or undoing must not
            // depend on whether the last click went to the image, the image list or the labels.
            case ContextType.EDITOR:
            case ContextType.LEFT_NAVBAR:
            case ContextType.RIGHT_NAVBAR:
                ContextManager.actions = EditorContext.getActions();
                break;
            case ContextType.POPUP:
                ContextManager.actions = PopupContext.getActions();
                break;
            default:
                ContextManager.actions = [];
        }
    }

    public static restoreCtx(): void {
        ContextManager.updateCtx(ContextManager.contextHistory.pop());
    }

    private static onDown(event: KeyboardEvent): void {
        const keyCode: string = ContextManager.getKeyCodeFromEvent(event);
        // Caps Lock and the other lock keys switch a state, they are not held as part of a combo
        if (LOCK_KEYS.includes(keyCode)) {
            return;
        }
        if (!ContextManager.isInCombo(keyCode)) {
            ContextManager.addToCombo(keyCode);
        }
        ContextManager.rememberKeyOfCode(event.code, keyCode);
        ContextManager.execute(event);
    }

    private static onUp(event: KeyboardEvent): void {
        const keyCode: string = ContextManager.getKeyCodeFromEvent(event);
        ContextManager.getReleasedKeyCodes(event.code, keyCode).forEach((releasedKeyCode: string) => {
            ContextManager.executeRelease(releasedKeyCode, event);
            ContextManager.removeFromCombo(releasedKeyCode);
        });
    }

    public static onFocus() {
        ContextManager.activeCombo = [];
        ContextManager.keysByCode.clear();
    }

    private static rememberKeyOfCode(code: string, keyCode: string): void {
        if (!code) {
            return;
        }
        const keyCodes: Set<string> = ContextManager.keysByCode.get(code) || new Set<string>();
        keyCodes.add(keyCode);
        ContextManager.keysByCode.set(code, keyCodes);
    }

    // The released key, plus every key its physical key produced since it went down
    private static getReleasedKeyCodes(code: string, keyCode: string): string[] {
        const keyCodes = new Set<string>(code ? ContextManager.keysByCode.get(code) : undefined);
        if (code) {
            ContextManager.keysByCode.delete(code);
        }
        keyCodes.add(keyCode);
        return Array.from(keyCodes);
    }

    private static execute(event: KeyboardEvent): void {
        // Keys typed into a text field (e.g. the project name) are text, not shortcuts - an "a" in
        // a name must not move to the previous image. Escape still goes through to close popups.
        if (ContextManager.isTypingInTextField(event) && event.key !== 'Escape') {
            return;
        }
        // A focused select takes arrows and letters to change its value (the image list sort):
        // they go to it alone, not to the shortcuts as well.
        if (event.target instanceof HTMLSelectElement && event.key !== 'Escape') {
            return;
        }
        let isShortcut: boolean = false;
        for (let i = 0; i < ContextManager.actions.length; i++) {
            const hotKey: HotKeyAction = ContextManager.actions[i];
            if (ContextManager.matchActiveCombo(hotKey.keyCombo, event)) {
                isShortcut = true;
                hotKey.action(event);
            }
        }
        // A button keeps the focus once clicked (e.g. the image list filters): Space or Enter as a
        // shortcut must not also press it again.
        if (isShortcut && ContextManager.isFocusedOnButton(event)) {
            event.preventDefault();
        }
    }

    private static isFocusedOnButton(event: KeyboardEvent): boolean {
        const target = event.target;
        return target instanceof HTMLButtonElement || (target instanceof HTMLInputElement &&
            NON_TEXT_INPUT_TYPES.includes(target.type.toLowerCase()));
    }

    // Fires onRelease for actions whose combo was matching right before this key let go - i.e. the
    // combo stops matching because of THIS key release, not merely because some other key is up.
    private static executeRelease(releasedKeyCode: string, event: KeyboardEvent): void {
        for (let i = 0; i < ContextManager.actions.length; i++) {
            const hotKey: HotKeyAction = ContextManager.actions[i];
            if (!hotKey.onRelease || hotKey.keyCombo.indexOf(releasedKeyCode) === -1) {
                continue;
            }
            if (ContextManager.matchActiveCombo(hotKey.keyCombo, event)) {
                hotKey.onRelease(event);
            }
        }
    }

    private static isTypingInTextField(event: KeyboardEvent): boolean {
        const target = event.target;
        if (!(target instanceof HTMLElement)) {
            return false;
        }
        if (target.isContentEditable || target instanceof HTMLTextAreaElement) {
            return true;
        }
        return target instanceof HTMLInputElement &&
            !NON_TEXT_INPUT_TYPES.includes(target.type.toLowerCase());
    }

    private static isInCombo(keyCode: string): boolean {
        return ContextManager.activeCombo.indexOf(keyCode) >= 0;
    }

    private static addToCombo(keyCode: string): void {
        ContextManager.activeCombo.push(keyCode);
    }

    private static removeFromCombo(keyCode: string): void {
        // letting go of Shift before a letter releases that letter in the other case ("C" goes
        // down, "c" comes up), which would otherwise leave it held and break every later combo
        const index: number = ContextManager.activeCombo.findIndex((activeKeyCode: string) =>
            activeKeyCode.toLowerCase() === keyCode.toLowerCase()
        );
        if (index >= 0) {
            ContextManager.activeCombo.splice(index, 1);
        }
    }

    private static getKeyCodeFromEvent(event: KeyboardEvent): string {
        return event.key;
    }

    // With Caps Lock on, a key still matches the shortcut it would match with Caps Lock off: "A"
    // moves to the previous image like "a", and a digit key toggles its tag like Shift + digit.
    // The digit key goes by its physical key (event.code): Caps Lock types the digit on a Windows
    // AZERTY keyboard, but the Linux French layout still types "&", "é", ... with Caps Lock on.
    private static matchActiveCombo(keyCombo: string[], event: KeyboardEvent): boolean {
        const activeCombo: string[] = ContextManager.activeCombo;
        if (ContextManager.matchCombo(activeCombo, keyCombo)) {
            return true;
        }
        const isCapsLockOn: boolean = !!event.getModifierState && event.getModifierState('CapsLock');
        if (!isCapsLockOn || activeCombo.includes('Shift')) {
            return false;
        }
        const lowerCaseCombo: string[] = activeCombo.map((keyCode: string) =>
            keyCode.length === 1 ? keyCode.toLowerCase() : keyCode
        );
        if (ContextManager.matchCombo(lowerCaseCombo, keyCombo)) {
            return true;
        }
        const digitMatch: RegExpMatchArray | null = (event.code || '').match(/^Digit([0-9])$/);
        if (!digitMatch) {
            return false;
        }
        const pressedKeys: Set<string> = ContextManager.keysByCode.get(event.code) || new Set([event.key]);
        const digitCombo: string[] = lowerCaseCombo
            .filter((keyCode: string) => !pressedKeys.has(keyCode))
            .concat(digitMatch[1], 'Shift');
        return ContextManager.matchCombo(digitCombo, keyCombo);
    }

    private static matchCombo(combo1: string[], combo2: string[]): boolean {
        return isEmpty(xor(combo1, combo2))
    }
}