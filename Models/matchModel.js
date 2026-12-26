export default function matchModel(sequelize, DataTypes) {
  const Match = sequelize.define('match', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    title: { type: DataTypes.STRING, allowNull: false },
    filename: { type: DataTypes.STRING, allowNull: false },
    videoPath: { type: DataTypes.STRING, allowNull: false },
    playedAt: { type: DataTypes.DATE, allowNull: true }, // null: nobody said, the day it was put in counts
    playerSide: { type: DataTypes.ENUM('near', 'far'), defaultValue: 'near' },
    // The second of the video at which the player stood on that side: later they change ends.
    pickedAt: { type: DataTypes.FLOAT, allowNull: true },
    analysisSubject: { type: DataTypes.STRING, allowNull: false, defaultValue: 'self' },
    identityMethod: { type: DataTypes.STRING, allowNull: false, defaultValue: 'side_selection' },
    focusLabel: { type: DataTypes.STRING, allowNull: true },
    status: {
      // queued -> processing -> awaiting_calibration -> analyzing -> done | failed
      type: DataTypes.STRING,
      defaultValue: 'queued',
    },
    progressPct: { type: DataTypes.INTEGER, defaultValue: 0 },
    progressStage: { type: DataTypes.STRING, defaultValue: '' },
    progressDetail: { type: DataTypes.STRING, defaultValue: '' },
    error: { type: DataTypes.TEXT, allowNull: true },
    maxFrames: { type: DataTypes.INTEGER, allowNull: true },
    court: { type: DataTypes.JSONB, allowNull: true },
    meta: { type: DataTypes.JSONB, allowNull: true },
    stats: { type: DataTypes.JSONB, allowNull: true },
    aiInsights: { type: DataTypes.JSONB, allowNull: true },
    aiInsightsStatus: { type: DataTypes.STRING, allowNull: false, defaultValue: 'not_requested' },
    // What the person said about the score, always [you, opponent] (Helpers/told.js):
    // { zero, start, game, result, scores: { [rallyId]: [you, opponent] } }
    scoring: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    // ... and about who won a rally: { [rallyId]: 'near' | 'far' | 'none' } (none: it was no point)
    pointCorrections: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    // ... and about what a stroke was: { "61.73:near": { name, hand } } (the second it was hit at, and by whom)
    strokeCorrections: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
  });

  return { Match };
}
