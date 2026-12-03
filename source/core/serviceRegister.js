export default function serviceRegister() {
  const records = new Map();

  return {
    provide(name, api, owner) {
      if (records.has(name)) throw new Error(`service "${name}" is already provided by "${records.get(name).owner}"`);

      const record = { api, owner };
      records.set(name, record);
      return () => {
        if (records.get(name) === record) records.delete(name);
      };
    },

    get: (name) => records.get(name)?.api ?? null,

    require(name, caller) {
      const record = records.get(name);
      if (!record) throw new Error(`"${caller}" requires service "${name}", which is not provided`);
      return record.api;
    },

    owners: () => Object.fromEntries([...records].map(([name, record]) => [name, record.owner])),
  };
}
