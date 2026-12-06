import { authApi, readDatabase, updateDatabase } from './mockApi.js';
import { createRegistration, residencyRows } from './residencyLogic.js';

export const residencyApi = {
  async list() {
    const data = readDatabase();
    return { households: data.households, residents: data.residents, records: residencyRows(data) };
  },
  async get(id) {
    const record = residencyRows(readDatabase()).find((item) => item.id === id);
    if (!record) throw new Error('Không tìm thấy hồ sơ cư trú.');
    return record;
  },
  async create(values) {
    const user = authApi.session();
    if (!user) throw new Error('Vui lòng đăng nhập lại.');
    return updateDatabase((data) => createRegistration(data, values, user, crypto.randomUUID(), new Date().toISOString()));
  },
};
