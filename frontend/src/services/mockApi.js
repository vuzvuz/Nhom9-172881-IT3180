import { households, residents } from '../data/mockData.js';
import { validateHousehold, validateLogin, validatePasswordChange, validateResident } from './validation.js';
import { residentStatus } from './residencyLogic.js';

const databaseKey = 'bluemoon-sprint1-data-v1';
const sessionKey = 'bluemoon-sprint1-session';
const delay = () => new Promise((resolve) => setTimeout(resolve, 220));
const demoUser = { username: 'admin', name: 'Quản trị viên' };

export const demoCredentials = { username: demoUser.username, password: 'BlueMoon123!' };
let demoPassword = demoCredentials.password;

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
export function updateDatabase(change) {
  const run = () => {
    const { data, result } = change(readDatabase());
    saveDatabase(data);
    return result;
  };
  return globalThis.navigator?.locks
    ? navigator.locks.request(databaseKey, run)
    : Promise.resolve().then(run);
}

export const householdApi = {
  async list() {
    await delay();
    return readDatabase().households;
  },
  async create(values) {
    await delay();
    return updateDatabase((data) => {
      requireValid(validateHousehold(values, data.households));

      const household = {
        id: crypto.randomUUID(),
        apartmentNumber: values.apartmentNumber.trim().toUpperCase(),
        area: Number(values.area),
        headName: values.headName.trim(),
      };
      return { data: { ...data, households: [household, ...data.households] }, result: household };
    });
  },
};

export const residentApi = {
  async list() {
    await delay();
    const data = readDatabase();
    return data.residents.map((resident) => ({ ...resident, residencyStatus: residentStatus(resident, data.residencyRecords) }));
  },
  async save(values, id) {
    await delay();
    return updateDatabase((data) => {
      requireValid(validateResident(values, data.households));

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
    });
  },
};

export const authApi = {
  session() {
    try {
      return sessionStorage.getItem(sessionKey) === demoUser.username ? demoUser : null;
    } catch {
      return null;
    }
  },
  async login(values) {
    await delay();
    requireValid(validateLogin(values));
    if (values.username.trim() !== demoUser.username || values.password !== demoPassword) {
      throw new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
    }
    sessionStorage.setItem(sessionKey, demoUser.username);
    return demoUser;
  },
  logout() {
    sessionStorage.removeItem(sessionKey);
  },
  async changePassword(values) {
    await delay();
    if (!authApi.session()) throw new Error('Vui lòng đăng nhập lại.');
    requireValid(validatePasswordChange(values));
    if (values.currentPassword !== demoPassword) {
      throw new ValidationError({ currentPassword: 'Mật khẩu hiện tại không đúng.' });
    }
    demoPassword = values.newPassword;
  },
};
