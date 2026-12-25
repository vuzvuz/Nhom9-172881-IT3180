import { dateInputValue, validateResident } from './validation.js';
import { searchText } from '../utils/format.js';

export const residencyTypes = { temporary: 'Tạm trú', absent: 'Tạm vắng' };
export const termLabels = { upcoming: 'Chưa bắt đầu', active: 'Trong thời hạn', expired: 'Đã hết hạn' };

export function validDate(value) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateDateRange(values) {
  const errors = {};
  if (!validDate(values.startDate)) errors.startDate = 'Vui lòng nhập ngày bắt đầu hợp lệ.';
  if (!validDate(values.endDate)) errors.endDate = 'Vui lòng nhập ngày kết thúc hợp lệ.';
  else if (validDate(values.startDate) && values.endDate <= values.startDate) {
    errors.endDate = 'Ngày kết thúc phải lớn hơn ngày bắt đầu.';
  }
  return errors;
}

export function validateResidency(values, households, residents) {
  const errors = validateDateRange(values);
  if (!residencyTypes[values.type]) errors.type = 'Loại đăng ký không hợp lệ.';
  if (!households.some((item) => item.id === values.householdId && item.isActive !== false)) errors.householdId = 'Vui lòng chọn căn hộ đang hoạt động.';
  if (!values.reason?.trim()) errors.reason = 'Vui lòng nhập lý do.';
  else if (values.reason.trim().length > 1000) errors.reason = 'Lý do tối đa 1.000 ký tự.';
  if (values.type === 'temporary') Object.assign(errors, validateResident(values, households));
  if (values.type === 'absent' && !residents.some((item) => item.id === values.residentId && item.householdId === values.householdId && item.isResiding !== false)) {
    errors.residentId = 'Vui lòng chọn nhân khẩu thuộc căn hộ.';
  }
  return errors;
}

// Giả định demo: trạng thái theo lần đăng ký gần nhất, có hiệu lực ngay khi xác nhận.
// Thời hạn chỉ là thông tin riêng; không tự sửa/xóa hồ sơ khi hết hạn.
export function residentStatus(resident, records = []) {
  if (resident.isResiding === false) return 'Đã chuyển đi';
  const latest = records.find((record) => record.residentId === resident.id);
  return latest ? residencyTypes[latest.type] : (resident.residencyStatus || 'Thường trú');
}

export function termStatus(record, today = dateInputValue()) {
  return today < record.startDate ? 'upcoming' : today > record.endDate ? 'expired' : 'active';
}

export function createRegistration(data, values, user, id, now) {
  const records = data.residencyRecords ?? [];
  const previous = values.requestId && records.find((record) => record.requestId === values.requestId);
  if (previous) return { data, result: previous };
  const errors = validateResidency(values, data.households, data.residents);
  if (Object.keys(errors).length) throw Object.assign(new Error('Vui lòng kiểm tra các trường được đánh dấu.'), { fields: errors });
  let resident = data.residents.find((item) => item.id === values.residentId);
  if (values.type === 'temporary') {
    const nationalId = values.nationalId.trim();
    resident = data.residents.find((item) => nationalId ? item.nationalId === nationalId
      : !item.nationalId && item.householdId === values.householdId && item.birthDate === values.birthDate
        && searchText(item.fullName.trim()) === searchText(values.fullName.trim()));
    if (resident && (resident.householdId !== values.householdId || resident.birthDate !== values.birthDate
      || searchText(resident.fullName.trim()) !== searchText(values.fullName.trim()))) {
      throw Object.assign(new Error('CCCD đã thuộc hồ sơ khác. Vui lòng kiểm tra tại màn hình nhân khẩu.'), { fields: { nationalId: 'CCCD đã tồn tại với thông tin khác.' } });
    }
    resident ??= { id: id + '-resident', householdId: values.householdId, fullName: values.fullName.trim(),
      birthDate: values.birthDate, nationalId, relationship: values.relationship };
  }
  if (resident.isResiding === false) throw new Error('Nhân khẩu đã chuyển đi. Hãy cập nhật trạng thái cư trú trước.');
  if (records.some((record) => record.residentId === resident.id && record.startDate <= values.endDate && record.endDate >= values.startDate)) {
    throw new Error('Nhân khẩu đã có đăng ký trong khoảng thời gian này. Vui lòng kiểm tra lại.');
  }
  const record = { id, residentId: resident.id, type: values.type, startDate: values.startDate, endDate: values.endDate,
    reason: values.reason.trim(), createdBy: user.username, createdAt: now, requestId: values.requestId };
  const residents = data.residents.some((item) => item.id === resident.id) ? data.residents : [resident, ...data.residents];
  return { data: { ...data, residents, residencyRecords: [record, ...records] }, result: record };
}

export function residencyRows(data) {
  return (data.residencyRecords ?? []).map((record) => {
    const resident = data.residents.find((item) => item.id === record.residentId);
    const household = data.households.find((item) => item.id === resident?.householdId);
    return { ...record, fullName: resident?.fullName ?? 'Không tìm thấy nhân khẩu', nationalId: resident?.nationalId ?? '',
      householdId: household?.id, apartmentNumber: household?.apartmentNumber ?? '—', birthDate: resident?.birthDate,
      relationship: resident?.relationship, term: termStatus(record) };
  });
}

export function filterResidency(rows, filters) {
  const term = searchText((filters.q ?? '').trim());
  return rows.filter((row) => searchText(`${row.fullName} ${row.nationalId} ${row.apartmentNumber}`).includes(term)
    && (!filters.type || row.type === filters.type) && (!filters.term || row.term === filters.term)
    && (!filters.from || row.endDate >= filters.from) && (!filters.to || row.startDate <= filters.to));
}

export function residencyText(rows) {
  const clean = (value) => String(value ?? '').replace(/[\t\r\n]+/g, ' ');
  return '\uFEFF' + [['Họ và tên', 'CCCD', 'Căn hộ', 'Loại đăng ký', 'Ngày bắt đầu', 'Ngày kết thúc', 'Lý do'],
    ...rows.map((row) => [row.fullName, row.nationalId, row.apartmentNumber, residencyTypes[row.type], row.startDate, row.endDate, row.reason])]
    .map((cells) => cells.map(clean).join('\t')).join('\r\n');
}
