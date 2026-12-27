type Store = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

// SecureStore values on some iOS releases are limited to 2 KB. Keep each
// chunk below that threshold even for four-byte Unicode characters.
const chunkLength = 480;

export function createSessionStorage(secure: Store, legacy: Store) {
  // Serialize access so logout cannot race a partially persisted refresh.
  let queue = Promise.resolve();
  function serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation);
    queue = result.then(() => undefined, () => undefined);
    return result;
  }

  async function readKeys(key: string): Promise<string[]> {
    const manifest = await secure.getItem(key);
    if (!manifest) return [];
    const [bank, count] = manifest.split(":");
    if ((bank !== "a" && bank !== "b") || !/^[1-9]\d{0,3}$/.test(count)) {
      await secure.removeItem(key);
      return [];
    }
    return Array.from({ length: Number(count) }, (_, index) => `${key}.${bank}.${index}`);
  }

  async function clear(key: string, keys: string[]): Promise<void> {
    // The install marker prevents previously retained iOS Keychain data
    // from restoring a session after the app has been removed.
    await legacy.removeItem(`${key}.installed`);
    await secure.removeItem(key);
    await Promise.all(keys.map((part) => secure.removeItem(part)));
  }

  return {
    getItem: (key: string) => serialize(async () => {
      // Require fresh authentication on upgrade. Never import a plaintext token.
      await legacy.removeItem(key);
      const keys = await readKeys(key);
      if (!keys.length) return null;
      if (await legacy.getItem(`${key}.installed`) !== "1") {
        await clear(key, keys);
        return null;
      }
      const parts = await Promise.all(keys.map((part) => secure.getItem(part)));
      if (parts.includes(null)) {
        await clear(key, keys);
        return null;
      }
      return parts.join("");
    }),

    setItem: (key: string, value: string) => serialize(async () => {
      if (!value.length) throw new Error("Empty session");
      await legacy.removeItem(key);
      const previous = await readKeys(key);
      const bank = previous[0] === `${key}.a.0` ? "b" : "a";
      const characters = Array.from(value);
      const written: string[] = [];
      try {
        for (let start = 0; start < characters.length; start += chunkLength) {
          const part = `${key}.${bank}.${written.length}`;
          await secure.setItem(part, characters.slice(start, start + chunkLength).join(""));
          written.push(part);
        }
        // Publish only a complete generation, retaining the old one on failure.
        await legacy.setItem(`${key}.installed`, "1");
        await secure.setItem(key, `${bank}:${written.length}`);
      } catch (error) {
        await Promise.all(written.map((part) => secure.removeItem(part)));
        throw error;
      }
      await Promise.all(previous.map((part) => secure.removeItem(part)));
    }),

    removeItem: (key: string) => serialize(async () => {
      await legacy.removeItem(key);
      await clear(key, await readKeys(key));
    })
  };
}
