// The nine stages of the pipeline as the Lab knows them: what a candidate gets to work with, and which files of the main
// pipeline it is meant for in the end.
export const LAB_STAGES = {
  1: {
    slug: 'video-intake',
    title: 'Video intake and reference frame',
    inputs: ['video', 'meta.json', 'frame.jpg', 'thumb.jpg'],
    productionTargets: ['NetCordBE/Helpers/uploads.js', 'NetCordML/pipeline/video.py', 'NetCordML/pipeline/find_court.py'],
  },
  2: {
    slug: 'court-lines',
    title: 'Court line detection and calibration',
    inputs: ['frame.jpg', 'thumb.jpg', 'corners.json', 'corners_auto.json', 'court.json'],
    productionTargets: ['NetCordML/services/court_search.py', 'NetCordML/services/court_camera.py'],
  },
  3: {
    slug: 'player-pose',
    title: 'Player pose detection',
    inputs: ['video', 'meta.json'],
    productionTargets: ['NetCordML/services/people.py:track_people'],
  },
  4: {
    slug: 'shuttle-tracking',
    title: 'Shuttle detection and tracking',
    inputs: ['video', 'meta.json', 'shuttle.json'],
    productionTargets: ['NetCordML/services/shuttle_aligned.py', 'NetCordML/services/shuttle_path.py'],
  },
  5: {
    slug: 'player-identity',
    title: 'Player identity and filtering',
    inputs: ['people.npz', 'cuts.json', 'court.json', 'meta.json', 'tracking.json', 'positions.json'],
    productionTargets: ['NetCordML/services/players.py:choose', 'NetCordML/services/players.py:locate'],
  },
  6: {
    slug: 'rally-boundaries',
    title: 'Rally start and end detection',
    inputs: ['video', 'positions.json', 'meta.json', 'shots.json'],
    productionTargets: ['NetCordML/services/serves.py', 'NetCordML/services/first_look.py'],
  },
  7: {
    slug: 'stroke-detection',
    title: 'Hit, stroke, and point detection',
    inputs: ['video', 'shuttle.json', 'tracking.json', 'positions.json', 'court.json', 'meta.json', 'shots.json', 'points.json'],
    productionTargets: ['NetCordML/rally/chain.py', 'NetCordML/rally/strokes.py', 'NetCordML/match/score.py'],
  },
  8: {
    slug: 'strategy-summaries',
    title: 'Strategy and rally summaries',
    inputs: ['shots.json', 'points.json', 'stats.json', 'stroke_corrections.json'],
    productionTargets: ['NetCordML/match/book.py', 'NetCordBE/Helpers/report/playerReport.js'],
  },
  9: {
    slug: 'metrics-reveal',
    title: 'Metrics and final reveal',
    inputs: ['positions.json', 'stats.json', 'heatmap.png', 'movement_trail.png', 'overlay.mp4', 'source.mp4', 'shots.json', 'points.json'],
    productionTargets: ['NetCordML/services/match_stats.py', 'NetCordML/services/court_plot.py', 'NetCordFE/src/pages/MatchDetail.jsx', 'NetCordFE/src/pages/PlayerProgress.jsx'],
  },
};

export const folderOf = (stageId) => `stage-${String(stageId).padStart(2, '0')}-${LAB_STAGES[stageId].slug}`;
