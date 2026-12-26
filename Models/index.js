import { DataTypes } from 'sequelize';
import { sequelize, Sequelize, Op } from './db.js';
import accountModel from './accountModel.js';
import playerModel from './playerModel.js';
import matchModel from './matchModel.js';
import shareModel from './shareModel.js';
import userModel from './userModel.js';
import { ensureDataDirectories } from '../Utils/paths.js';

ensureDataDirectories();

const models = {
  ...userModel(sequelize, DataTypes),
  ...accountModel(sequelize, DataTypes),
  ...playerModel(sequelize, DataTypes),
  ...matchModel(sequelize, DataTypes),
  ...shareModel(sequelize, DataTypes),
};

const { User, Account, Player, Match, Share } = models;

User.hasMany(Account, { as: 'accounts', foreignKey: 'ownerUserId' });
Account.belongsTo(User, { as: 'owner', foreignKey: 'ownerUserId' });

Account.hasMany(Player, { foreignKey: 'accountId', onDelete: 'CASCADE' });
Player.belongsTo(Account, { foreignKey: 'accountId' });

Player.hasMany(Match, { foreignKey: 'playerId', onDelete: 'CASCADE' });
Match.belongsTo(Player, { foreignKey: 'playerId' });

Player.hasMany(Share, { foreignKey: { name: 'playerId', allowNull: false }, onDelete: 'CASCADE' });
Share.belongsTo(Player, { foreignKey: 'playerId' });
Match.hasMany(Share, { foreignKey: { name: 'matchId', allowNull: true }, onDelete: 'CASCADE' }); // none: the link is about all matches

export async function initDb() {
  await sequelize.authenticate();
  await sequelize.sync({ alter: process.env.DB_ALTER === 'true' });
  await ensureApplicationSchema();
}

export { sequelize, Sequelize, Op, User, Account, Player, Match, Share };
export default { sequelize, Sequelize, Op, ...models };

async function ensureApplicationSchema() {
  const queryInterface = sequelize.getQueryInterface();
  const addColumn = async (table, columns, name, definition) => {
    if (columns[name]) return;
    await queryInterface.addColumn(table, name, definition);
  };

  const accountColumns = await queryInterface.describeTable('accounts');
  await addColumn('accounts', accountColumns, 'ownerUserId', {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
  });

  const playerColumns = await queryInterface.describeTable('players');
  await addColumn('players', playerColumns, 'plan', { type: DataTypes.JSONB, allowNull: true });

  const matchColumns = await queryInterface.describeTable('matches');
  await addColumn('matches', matchColumns, 'playedAt', { type: DataTypes.DATE, allowNull: true });
  await addColumn('matches', matchColumns, 'analysisSubject', {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'self',
  });
  await addColumn('matches', matchColumns, 'identityMethod', {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'side_selection',
  });
  await addColumn('matches', matchColumns, 'focusLabel', {
    type: DataTypes.STRING,
    allowNull: true,
  });
  await addColumn('matches', matchColumns, 'pickedAt', {
    type: DataTypes.FLOAT,
    allowNull: true,
  });
  await addColumn('matches', matchColumns, 'aiInsights', {
    type: DataTypes.JSONB,
    allowNull: true,
  });
  await addColumn('matches', matchColumns, 'aiInsightsStatus', {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'not_requested',
  });
  await addColumn('matches', matchColumns, 'pointCorrections', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {},
  });
  await addColumn('matches', matchColumns, 'strokeCorrections', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {},
  });
  await addColumn('matches', matchColumns, 'scoring', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {},
  });
}
