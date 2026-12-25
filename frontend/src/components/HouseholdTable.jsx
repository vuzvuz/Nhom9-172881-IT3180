import { Building2, Pencil } from 'lucide-react';
import { DataTable } from './Management.jsx';
import { formatNumber } from '../utils/format.js';

export default function HouseholdTable({ households, onEdit, onStatus }) {
  const manage = Boolean(onEdit && onStatus);
  return (
    <DataTable label="Danh sách hộ gia đình" columns={['Căn hộ', 'Chủ hộ', 'Diện tích', ...(manage ? ['Trạng thái', 'Thao tác'] : [])]}>
      {households.map((household) => (
        <tr key={household.id}>
          <th scope="row">
            <div className="cell-leading">
              <span className="table-icon"><Building2 size={17} /></span>
              {household.apartmentNumber}
            </div>
          </th>
          <td>{household.headName}</td>
          <td>{formatNumber(household.area)} m²</td>
          {manage && <>
            <td><span className="residency-status">{household.isActive === false ? 'Đã vô hiệu hóa' : 'Đang hoạt động'}</span></td>
            <td><div className="fee-buttons">
              <button className="icon-button edit-button" aria-label={`Sửa hộ ${household.apartmentNumber}`} onClick={() => onEdit(household)}><Pencil size={17} /></button>
              <button className="button button--secondary" onClick={() => onStatus(household)}>{household.isActive === false ? 'Kích hoạt' : 'Vô hiệu hóa'}</button>
            </div></td>
          </>}
        </tr>
      ))}
    </DataTable>
  );
}
