export interface KeyValue {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(prefix: string): Promise<string[]>;
}
export interface PickedImage {
  uri: string;
  mime: string;
}
export interface Platform {
  isWeb: boolean;
  /** Ordinary storage: IndexedDB on web, MMKV on phones. */
  store: KeyValue;
  /** Encrypted storage for the session on phones. The web uses an HttpOnly cookie instead. */
  secrets: Omit<KeyValue, 'keys'> | null;
  /** "Pixel 9, Android 16", for the list of signed-in devices. The web leaves it to the server. */
  device: string | null;
  randomFill(bytes: Uint8Array): Uint8Array;
  /** The connection came or went, or the app is in front again. */
  onConnection(callback: () => void): () => void;
  /** Runs one at a time across every open tab of the same browser. */
  alone<T>(name: string, work: () => Promise<T>): Promise<T>;
  addFile(form: FormData, image: PickedImage): Promise<void>;
  /** Shares the file on phones and downloads it on web. */
  saveFile(file: { name: string; mime: string; encoding: 'utf8' | 'base64'; data: string }): Promise<void>;
  openSignIn(url: string): Promise<void>;
}
