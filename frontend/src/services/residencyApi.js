import { authApi, readDatabase, updateDatabase } from './mockApi.js';
import { createRegistration, residencyRows } from './residencyLogic.js';

export const residencyApi = {
  async list() {
    authApi.capture('population')();
    const data = readDatabase();
    return { households: data.households, residents: data.residents, records: residencyRows(data) };
  },
  async get(id) {
    authApi.capture('population')();
    const record = residencyRows(readDatabase()).find((item) => item.id === id);
    if (!record) throw new Error('Không tìm thấy hồ sơ cư trú.');
    return record;
  },
  async create(values) {
    const ensure = authApi.capture('population');
    return updateDatabase((data) => createRegistration(data, values, ensure(), crypto.randomUUID(), new Date().toISOString()), ensure);
  },
};
