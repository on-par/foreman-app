/** Recorded from gh 2.108.0 on public PRs, then cut down and scrubbed of real names, ids and URLs. */
export const checksRecording: unknown = [
  {
    data: {
      repository: {
        pullRequest: {
          statusCheckRollup: {
            contexts: {
              pageInfo: { hasNextPage: false, endCursor: "MjU" },
              nodes: [
                {
                  __typename: "CheckRun",
                  id: "CR_1",
                  name: "lint",
                  status: "COMPLETED",
                  conclusion: "SUCCESS",
                  detailsUrl:
                    "https://github.com/tallgrass/ledger-web/actions/runs/1001/job/1007",
                  isRequired: false,
                  checkSuite: {
                    workflowRun: {
                      databaseId: 1001,
                      event: "pull_request",
                      workflow: { name: "Lint" },
                    },
                  },
                },
                {
                  __typename: "CheckRun",
                  id: "CR_2",
                  name: "build (ubuntu-latest)",
                  status: "COMPLETED",
                  conclusion: "SUCCESS",
                  detailsUrl:
                    "https://github.com/tallgrass/ledger-web/actions/runs/1002/job/1009",
                  isRequired: true,
                  checkSuite: {
                    workflowRun: {
                      databaseId: 1002,
                      event: "pull_request",
                      workflow: { name: "Unit and Integration Tests" },
                    },
                  },
                },
                {
                  __typename: "CheckRun",
                  id: "CR_3",
                  name: "build (windows-latest)",
                  status: "COMPLETED",
                  conclusion: "FAILURE",
                  detailsUrl:
                    "https://github.com/tallgrass/ledger-web/actions/runs/1002/job/1010",
                  isRequired: true,
                  checkSuite: {
                    workflowRun: {
                      databaseId: 1002,
                      event: "pull_request",
                      workflow: { name: "Unit and Integration Tests" },
                    },
                  },
                },
                {
                  __typename: "CheckRun",
                  id: "CR_4",
                  name: "integration-tests (ubuntu-latest)",
                  status: "COMPLETED",
                  conclusion: "SUCCESS",
                  detailsUrl:
                    "https://github.com/tallgrass/ledger-web/actions/runs/1002/job/1008",
                  isRequired: false,
                  checkSuite: {
                    workflowRun: {
                      databaseId: 1002,
                      event: "pull_request",
                      workflow: { name: "Unit and Integration Tests" },
                    },
                  },
                },
                {
                  __typename: "CheckRun",
                  id: "CR_5",
                  name: "ready-for-review",
                  status: "COMPLETED",
                  conclusion: "SKIPPED",
                  detailsUrl:
                    "https://github.com/tallgrass/ledger-web/actions/runs/1003/job/1011",
                  isRequired: false,
                  checkSuite: {
                    workflowRun: {
                      databaseId: 1003,
                      event: "pull_request_target",
                      workflow: { name: "PR Triaging" },
                    },
                  },
                },
                {
                  __typename: "CheckRun",
                  id: "CR_6",
                  name: "ready-for-review",
                  status: "COMPLETED",
                  conclusion: "SKIPPED",
                  detailsUrl:
                    "https://github.com/tallgrass/ledger-web/actions/runs/1005/job/1013",
                  isRequired: false,
                  checkSuite: {
                    workflowRun: {
                      databaseId: 1005,
                      event: "pull_request_target",
                      workflow: { name: "PR Triaging" },
                    },
                  },
                },
                {
                  __typename: "CheckRun",
                  id: "CR_7",
                  name: "code-scan",
                  status: "COMPLETED",
                  conclusion: "SUCCESS",
                  detailsUrl:
                    "https://github.com/tallgrass/ledger-web/runs/1012",
                  isRequired: false,
                  checkSuite: { workflowRun: null },
                },
              ],
            },
          },
        },
      },
    },
  },
];

export const pendingRecording: unknown = [
  {
    data: {
      repository: {
        pullRequest: {
          statusCheckRollup: {
            contexts: {
              pageInfo: { hasNextPage: false, endCursor: "MTQ" },
              nodes: [
                {
                  __typename: "CheckRun",
                  id: "CR_8",
                  name: "build (windows-latest)",
                  status: "IN_PROGRESS",
                  conclusion: null,
                  detailsUrl:
                    "https://github.com/tallgrass/ledger-web/actions/runs/1006/job/1014",
                  isRequired: true,
                  checkSuite: {
                    workflowRun: {
                      databaseId: 1006,
                      event: "pull_request",
                      workflow: { name: "Unit and Integration Tests" },
                    },
                  },
                },
                {
                  __typename: "CheckRun",
                  id: "CR_9",
                  name: "integration-tests (macos-latest)",
                  status: "QUEUED",
                  conclusion: null,
                  detailsUrl:
                    "https://github.com/tallgrass/ledger-web/actions/runs/1006/job/1015",
                  isRequired: false,
                  checkSuite: {
                    workflowRun: {
                      databaseId: 1006,
                      event: "pull_request",
                      workflow: { name: "Unit and Integration Tests" },
                    },
                  },
                },
              ],
            },
          },
        },
      },
    },
  },
];

export const statusRecording: unknown = [
  {
    data: {
      repository: {
        pullRequest: {
          statusCheckRollup: {
            contexts: {
              pageInfo: { hasNextPage: false, endCursor: "Mg" },
              nodes: [
                {
                  __typename: "StatusContext",
                  id: "SC_10",
                  context: "license",
                  state: "FAILURE",
                  targetUrl: "https://ci.tallgrass.example/license/214",
                  isRequired: true,
                },
                {
                  __typename: "StatusContext",
                  id: "SC_11",
                  context: "merge-queue",
                  state: "PENDING",
                  targetUrl: "https://ci.tallgrass.example/queue/214",
                  isRequired: false,
                },
              ],
            },
          },
        },
      },
    },
  },
];

export const runsRecording: unknown = [
  {
    conclusion: "skipped",
    databaseId: 1005,
    event: "pull_request_target",
    status: "completed",
    url: "https://github.com/tallgrass/ledger-web/actions/runs/1005",
    workflowName: "PR Triaging",
  },
  {
    conclusion: "success",
    databaseId: 1004,
    event: "pull_request",
    status: "completed",
    url: "https://github.com/tallgrass/ledger-web/actions/runs/1004",
    workflowName: "Code Scanning",
  },
  {
    conclusion: "success",
    databaseId: 1003,
    event: "pull_request_target",
    status: "completed",
    url: "https://github.com/tallgrass/ledger-web/actions/runs/1003",
    workflowName: "PR Triaging",
  },
  {
    conclusion: "success",
    databaseId: 1001,
    event: "pull_request",
    status: "completed",
    url: "https://github.com/tallgrass/ledger-web/actions/runs/1001",
    workflowName: "Lint",
  },
  {
    conclusion: "failure",
    databaseId: 1002,
    event: "pull_request",
    status: "completed",
    url: "https://github.com/tallgrass/ledger-web/actions/runs/1002",
    workflowName: "Unit and Integration Tests",
  },
];
