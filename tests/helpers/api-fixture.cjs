const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ObjectId } = require('mongodb');
const root = path.resolve(__dirname, '../..');
const routeFiles = [['/parceiros', 'partners'], ['/fablabs', 'fablabs'], ['/impressoras', 'printers'], ['/usuarios', 'users']];

// Isolated test data only. This helper never reads MONGO_URI or connects to MongoDB.
function createFixtureDatabase() {
  const collections = new Map();
  return {
    collection(name) {
      if (collections.has(name)) return collections.get(name);
      const records = [];
      const matches = (record, filter, options = {}) => Object.entries(filter).every(([key, value]) => {
        const actual = record[key];
        if (value instanceof ObjectId) return actual instanceof ObjectId && actual.equals(value);
        if (options.collation?.strength === 2 && typeof actual === 'string') return actual.localeCompare(value, 'pt', { sensitivity: 'accent' }) === 0;
        return actual === value;
      });
      const collection = {
        records,
        find(filter = {}) {
          let result = records.filter(record => matches(record, filter));
          return {
            sort(order) { result = [...result].sort((a, b) => { for (const [key, direction] of Object.entries(order)) { if (a[key] < b[key]) return -direction; if (a[key] > b[key]) return direction; } return 0; }); return this; },
            async toArray() { return result.map(record => ({ ...record })); }
          };
        },
        async findOne(filter, options) { const record = records.find(record => matches(record, filter, options)); return record ? { ...record } : null; },
        async insertOne(value) {
          if (name === 'users' && records.some(record => record.email === value.email)) throw Object.assign(new Error('Email duplicado'), { code: 11000 });
          const record = { ...value, _id: new ObjectId() }; records.push(record); return { insertedId: record._id };
        },
        async updateOne(filter, update) { const record = records.find(record => matches(record, filter)); if (!record) return { matchedCount: 0 }; Object.assign(record, update.$set); return { matchedCount: 1 }; },
        async deleteOne(filter) { const index = records.findIndex(record => matches(record, filter)); if (index < 0) return { deletedCount: 0 }; records.splice(index, 1); return { deletedCount: 1 }; }
      };
      collections.set(name, collection);
      return collection;
    }
  };
}

function loadRoutes(database, prefix = '') {
  return routeFiles.map(([url, file]) => {
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync(path.join(root, prefix, 'src/routes', file + '.js'), 'utf8'), {
      module,
      require(name) {
        if (name === '../config/db') return { getDB: () => database };
        if (name === '../utils/helpers') return require('../../src/utils/helpers');
        throw new Error('Unexpected dependency: ' + name);
      },
      console
    });
    return [url, module.exports];
  });
}

module.exports = { createFixtureDatabase, loadRoutes };
