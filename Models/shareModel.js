// A link that opens a page without an account: everything about one player, or only one match. Taking it back is deleting it.
export default function shareModel(sequelize, DataTypes) {
  const Share = sequelize.define('share', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    token: { type: DataTypes.STRING, allowNull: false, unique: true },
    kind: { type: DataTypes.STRING, allowNull: false, defaultValue: 'player' }, // 'player' or 'coach': who it is for
    parts: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] }, // what is shown next to the summary (Controllers/shareController.js)
    seen: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    seenAt: { type: DataTypes.DATE, allowNull: true },
  });

  return { Share };
}
