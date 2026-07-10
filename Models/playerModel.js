export default function playerModel(sequelize, DataTypes) {
  const Player = sequelize.define('player', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    handedness: { type: DataTypes.ENUM('right', 'left'), allowNull: true },
    level: { type: DataTypes.STRING, allowNull: true },
  });

  return { Player };
}
