export default function userModel(sequelize, DataTypes) {
  const User = sequelize.define('user', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    auth0Id: { type: DataTypes.STRING, allowNull: true, unique: true },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
    firstName: { type: DataTypes.STRING, allowNull: true },
    lastName: { type: DataTypes.STRING, allowNull: true },
    picture: { type: DataTypes.TEXT, allowNull: true },
  }, {
    indexes: [{ fields: ['email'] }, { fields: ['auth0Id'] }],
  });

  return { User };
}
