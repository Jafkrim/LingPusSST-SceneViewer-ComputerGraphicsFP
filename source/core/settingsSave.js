import { callDebounce } from './lib/callDebounce.js';

export default function settingsSave({ delay }, { saved, folder, log }) {
  const writers = new Map();

  const write = async (name, data) => {
    if (!(await saved.write(folder, name, data))) log.warn(`could not save ${folder}/${name}.json`);
  };

  return {
    schedule(name, data) {
      if (!writers.has(name)) writers.set(name, callDebounce((payload) => write(name, payload), delay));
      writers.get(name)(data);
    },

    flush() {
      for (const writer of writers.values()) writer.flush();
    },
  };
}
