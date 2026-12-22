import { CustomButton, CustomSelect } from '../custom';

const UserRow = ({ user, onRoleChange, onDelete }) => {
    return (
        <tr>
            <td>{user.name}</td>
            <td>{user.email}</td>
            <td>{user.username || 'N/A'}</td>
            <td>
                <div style={{ width: '120px' }}>
                    <CustomSelect
                        value={user.role}
                        onChange={(e) => onRoleChange(user, e.target.value)}
                        noMargin
                    >
                        <option value="player">Jugador</option>
                        <option value="admin">Admin</option>
                    </CustomSelect>
                </div>
            </td>
            <td className="right-align">
                <CustomButton
                    flat
                    className="red-text"
                    icon="delete"
                    onClick={() => onDelete(user)}
                    tooltip="Eliminar Usuario"
                />
            </td>
        </tr>
    );
};

export default UserRow;
