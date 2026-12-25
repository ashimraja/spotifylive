import { DocumentDirectoryPath } from '@dr.pogodin/react-native-fs';

export const absolutePath = (relative: string): string => `${DocumentDirectoryPath}/${relative}`;
export const fileUri = (relative: string): string => `file://${absolutePath(relative)}`;
