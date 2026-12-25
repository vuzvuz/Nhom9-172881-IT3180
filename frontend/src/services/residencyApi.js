import { authApi, readDatabase, updateDatabase } from './mockApi.js';
import { createRegistration, filterResidency, residencyRows } from './residencyLogic.js';

export const residencyApi = {
  async list(filters = {}) {
    authApi.capture('population')();
    return filterResidency(residencyRows(readDatabase()), filters);
  },
  async get(id) {
    authApi.capture('population')();
    const record = residencyRows(readDatabase()).find((item) => item.id === id);
    if (!record) throw Object.assign(new Error('Không tìm thấy hồ sơ cư trú.'), { status: 404 });
    return record;
  },
  async create(values) {
    const ensure = authApi.capture('population');
    return updateDatabase((data) => createRegistration(data, values, ensure(), crypto.randomUUID(), new Date().toISOString()), ensure);
  },
};
