import { createContext, useContext } from 'react';

/** Display preferences read by shared UI components (set from 設定). */
export type UiPrefs = { showButtonLabels: boolean };
export const UiPrefsContext = createContext<UiPrefs>({ showButtonLabels: false });
export const useUiPrefs = () => useContext(UiPrefsContext);
