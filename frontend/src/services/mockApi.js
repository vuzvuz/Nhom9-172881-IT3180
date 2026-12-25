import { households, residents } from '../data/mockData.js';
import { validateHousehold, validateResident } from './validation.js';
import { residentStatus } from './residencyLogic.js';
import { authApi } from './authApi.js';
import { searchText } from '../utils/format.js';
export { authApi } from './authApi.js';

const databaseKey = 'bluemoon-sprint1-data-v1';
const delay = () => new Promise((resolve) => setTimeout(resolve, 220));

class ValidationError extends Error {
  constructor(fields) {
    super('Vui lòng kiểm tra các trường được đánh dấu.');
    this.fields = fields;
  }
}

function requireValid(errors) {
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export function readDatabase() {
  const saved = localStorage.getItem(databaseKey);
  if (!saved) return { households, residents };

  const data = JSON.parse(saved);
  if (!Array.isArray(data?.households) || !Array.isArray(data?.residents)) {
    throw new Error('Dữ liệu demo không hợp lệ.');
  }
  if (data.residencyRecords !== undefined && !Array.isArray(data.residencyRecords)) {
    throw new Error('Dữ liệu cư trú không hợp lệ.');
  }
  return data;
}

export function saveDatabase(data) {
  localStorage.setItem(databaseKey, JSON.stringify(data));
}

// Một lần ghi lưu cả nhân khẩu và hồ sơ cư trú. Các tab dùng chung khóa khi có Web Locks.
export function updateDatabase(change, ensure = authApi.capture('population')) {
  const run = () => {
    ensure();
    const { data, result } = change(readDatabase());
    ensure();
    saveDatabase(data);
    return result;
  };
  return globalThis.navigator?.locks
    ? navigator.locks.request(databaseKey, run)
    : Promise.resolve().then(run);
}

export const householdApi = {
  async list({ q = '', includeInactive = false } = {}) {
    const ensure = authApi.capture('population');
    await delay();
    ensure();
    const term = searchText(q.trim());
    return readDatabase().households.filter((home) => (includeInactive || home.isActive !== false)
      && [home.apartmentNumber, home.headName].some((value) => searchText(value).includes(term)));
  },
  async create(values) {
    const ensure = authApi.capture('population');
    await delay();
    ensure();
    return updateDatabase((data) => {
      requireValid(validateHousehold(values, data.households));

      const household = {
        id: crypto.randomUUID(),
        apartmentNumber: values.apartmentNumber.trim().toUpperCase(),
        area: Number(values.area),
        headName: values.headName.trim(),
        isActive: true,
      };
      return { data: { ...data, households: [household, ...data.households] }, result: household };
    }, ensure);
  },
  update: (id, values) => updateHousehold(id, (home, households) => {
    requireValid(validateHousehold(values, households, id));
    return { ...home, apartmentNumber: values.apartmentNumber.trim().toUpperCase(),
      area: Number(values.area), headName: values.headName.trim() };
  }),
  setActive: (id, isActive) => updateHousehold(id, (home) => ({ ...home, isActive })),
};

function updateHousehold(id, change) {
  return updateDatabase((data) => {
    const home = data.households.find((item) => item.id === id);
    if (!home) throw new Error('Không tìm thấy hộ gia đình.');
    const result = change(home, data.households);
    return { data: { ...data, households: data.households.map((item) => item.id === id ? result : item) }, result };
  });
}

export const residentApi = {
  async list({ householdId = '', includeMovedOut = true } = {}) {
    const ensure = authApi.capture('population');
    await delay();
    ensure();
    const data = readDatabase();
    return data.residents.filter((resident) => (!householdId || resident.householdId === householdId)
      && (includeMovedOut || resident.isResiding !== false))
      .map((resident) => ({ ...resident, residencyStatus: residentStatus(resident, data.residencyRecords) }));
  },
  async save(values, id) {
    const ensure = authApi.capture('population');
    await delay();
    ensure();
    return updateDatabase((data) => {
      requireValid(validateResident(values, data.households.filter((home) => home.isActive !== false)));

      if (id && !data.residents.some((resident) => resident.id === id)) {
        throw new Error('Nhân khẩu này không còn tồn tại.');
      }

      const resident = {
        ...data.residents.find((item) => item.id === id),
        id: id ?? crypto.randomUUID(),
        fullName: values.fullName.trim(),
        birthDate: values.birthDate,
        nationalId: values.nationalId.trim(),
        relationship: values.relationship,
        householdId: values.householdId,
      };
      const nextResidents = id
        ? data.residents.map((item) => (item.id === id ? resident : item))
        : [resident, ...data.residents];

      return { data: { ...data, residents: nextResidents }, result: { ...resident, residencyStatus: residentStatus(resident, data.residencyRecords) } };
    }, ensure);
  },
  moveOut: (id) => setResidentResiding(id, false),
  returnToResidence: (id) => setResidentResiding(id, true),
};

function setResidentResiding(id, isResiding) {
  return updateDatabase((data) => {
    const resident = data.residents.find((item) => item.id === id);
    if (!resident) throw new Error('Không tìm thấy nhân khẩu.');
    const updated = { ...resident, isResiding };
    const result = { ...updated, residencyStatus: residentStatus(updated, data.residencyRecords) };
    return { data: { ...data, residents: data.residents.map((item) => item.id === id ? updated : item) }, result };
  });
}

// Nguồn căn hộ tối thiểu cho dashboard tài chính; không gọi API hồ sơ dân cư.
export const billingHouseholdApi = {
  async list() {
    const ensure = authApi.capture('finance');
    await delay();
    ensure();
    return readDatabase().households.map(({ id, apartmentNumber, area }) => ({ id, apartmentNumber, area }));
  },
};
