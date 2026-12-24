// The files a new workspace starts with.
export const CANDIDATE = (stage) => `"""Temporary NetCord lab candidate for stage ${stage.id}: ${stage.title}.

Production never imports this file. Implement and iterate here, then port the
approved behavior into the production targets listed in manifest.json.
"""


def run(context):
    """Read context.input_dir and write isolated artifacts to context.output_dir."""
    return {
        "status": "workspace_ready",
        "message": "Implement the isolated candidate in this file before running accuracy trials.",
    }
`;

export const README = (stage, workspace) => `# Stage ${stage.id}: ${stage.title}

This workspace is isolated from the production pipeline.

## Loop

1. Treat \`inputs/\` as frozen fixtures.
2. Make experimental changes only in \`candidate.py\`.
3. Run with \`NetCordML/venv/bin/python NetCordML/lab/run_candidate.py --workspace ${workspace}\`.
4. Write generated artifacts only to \`outputs/\`.
5. Record accuracy and footage notes in \`review.md\`.
6. Promote by porting the approved implementation to the targets in \`manifest.json\`; never import this candidate from production.
`;

export const REVIEW = '# Review\n\n## Accuracy\n\n## Failure cases\n\n## Promotion decision\n';
