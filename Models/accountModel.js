export default function accountModel(sequelize, DataTypes) {
  const Account = sequelize.define('account', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    type: {
      type: DataTypes.ENUM('academy', 'individual'),
      allowNull: false
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    ownerUserId: {
      type: DataTypes.UUID,
      allowNull: true
    },
  });

  return { Account };
}
