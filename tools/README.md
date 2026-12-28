# Tools

Internal tooling of the workspace (`@koeroesi86/tools`, never published). The scripts are TypeScript in `src/`, compiled to `dist/` by `pnpm build`, and their tests (jest, `*.test.ts`) run with `pnpm test` in this folder or `pnpm test` in the root.

| Tool | What it does | Run |
| --- | --- | --- |
| [Versions](#versions) | prepares the versions of the packages for publishing | `pnpm generate-version` |
| [Channel benchmark](#channel-benchmark) | the channel between the server and a worker on its own: messages and bytes per second, the old IPC against the socket pair | `node tools/dist/scripts/channel-bench.js` |
| [Pull request description](#pull-request-description) | holds the description of a pull request to the template | `node tools/dist/scripts/check-pull-request.js description.md` |
| [Layout of added files](#layout-of-added-files) | holds the files a pull request adds to the layout rules of `CLAUDE.md` | `node tools/dist/scripts/check-layout.js origin/master` |
| [Merge queue](#merge-queue) | turns auto-merge on for labelled pull requests and rebases the first one in line | `node tools/dist/scripts/automerge-label.js`, `node tools/dist/scripts/rebase-auto-merge.js` |
| [Merged local branches](#merged-local-branches) | deletes the local branches whose pull request is merged | `node tools/dist/scripts/close-merged-branches.js` |
| [Coverage report](#coverage-report) | merges the unit test coverage of the packages into one markdown and json report | `pnpm test:coverage` |
| [Load tests](#load-tests) | k6 scenarios, the comparison with the base of a pull request, the job summary | `pnpm load-test`, `node tools/dist/scripts/compare-with-base.js`, `node tools/dist/scripts/summary.js` |

### Layout

Everything is in `src/`, the tests (`*.test.ts`) are next to the code they test:

| Folder | What is in it |
| --- | --- |
| `scripts/` | the entries, one file for every command: `version.ts`, `load-test.ts`, `compare.ts`, `compare-with-base.ts`, `summary.ts`, `runner.ts`, `check-pull-request.ts`, `check-layout.ts`, `automerge-label.ts`, `rebase-auto-merge.ts`, `close-merged-branches.ts`, `retry-load-tests.ts`, `channel-bench.ts` (and `channel-bench-child.ts`, the process it measures against). They read the arguments and the environment and call the utils, their tests run the compiled script from `dist/scripts/` |
| `k6/` | the k6 scenarios (`example.ts`, `cpu.ts`, `download.ts` and the others), which k6 runs itself and which have their own `tsconfig.k6.json` (in the root of `tools`) for the k6 types. `pnpm build` type checks them |
| `utils/` and `branches/`, `checks/`, `compare/`, `coverage-report/`, `load-test/`, `merge-queue/`, `report/`, `versions/` | the functions the scripts are made of, one per file; `utils/` holds what belongs to none of the domains |
| `types/` | the interfaces shared by the scripts and the utils |
| `constants/` | the limits and defaults of the scripts |
| `test-helpers/` | what several tests share (summaries to compare, servers on a free port, git repositories), not compiled |

## Versions

`src/scripts/version.ts` (`pnpm generate-version` in the root, run by the publish workflow, twice a day and by hand) prepares the versions of the workspace packages for publishing.
A package is published when it has no published release yet, or when its own folder or the folder of any workspace package it depends on changed since the commit that its latest published release was created from (`gitHead`).
Such packages get a new version and their commit written to `gitHead`. All the others get the version that is already on the registry, so the `workspace:` dependencies pointing at them are rewritten to an existing release and `pnpm publish` leaves them out.

| Environment | |
| --- | --- |
| `GITHUB_RUN_ID`, `GITHUB_REF_NAME` | required, used for the new version |
| `NPM_REGISTRY_URL` | the registry to compare with, defaults to https://registry.npmjs.org |
| `VERSION_DRY_RUN` | only print the plan without changing any file |
| `PUBLISH_ALL` | publish every package regardless of the changes |

## Channel benchmark

`node tools/dist/scripts/channel-bench.js [ipc|socket|both] [scale]` (needs `pnpm build`) measures the channel between the server and a worker without HTTP, which the load test cannot do: the number does not depend on Express, the runner or k6.
A child process echoes every message, the parent keeps a number of them in flight (1 or 64, 16 and 4 for the bigger bodies) and measures messages per second, megabytes of body per second, its own CPU time per message and the latency, for requests without a body and with bodies of 4 KiB, 64 KiB and 1 MiB.
`socket` is the `createChannel` of the pool of `node-worker`, the socket pair that workers get as their fourth stdio. `ipc` is what it replaced in #66, the IPC of node with the JSON of a request and its body as base64. `scale` multiplies the number of messages (the default is 1, a run is about a minute).
Pin it like the load test to compare runs, for example `taskset -c 0-2 node tools/dist/scripts/channel-bench.js`; on 3 cores the socket was 2-10 times faster with a body from 4 KiB and not faster without one.

## Coverage report

`pnpm test:coverage` in the root runs the unit tests of the packages and of the tools with coverage (not counted: tests, test helpers, examples, the k6 scenarios and the load test scripts of node-webserver that are not published) (needs `pnpm build`, the tools are run from `dist`) and then `scripts/coverage-report.ts`.
Developers open the html of a package (`packages/<name>/coverage/lcov-report/index.html`); `coverage/report.md` in the root is the same for reading as text, with a table of the packages and, for every file that is not fully covered, the line numbers that never ran, and `coverage/report.json` is that data for scripts. A line counts as covered when every statement on it ran. Nothing fails below a limit, and the output is not committed (`coverage` is ignored).

## Pull request description

The `description` job of `pr-checks.yml` runs `scripts/check-pull-request.ts` on the description of the pull request against `.github/pull_request_template.md` and is one of the `needs` of `required-checks`. The description is read when the job runs (`gh pr view`), so after editing it, re-run the job: a change of the description alone does not start a run.
It fails, with an error annotation per problem, when:

- a heading of the template is missing, except a section whose comment in the template says to delete it (Behaviour changes, Release);
- a section is empty or still the comment and empty bullet of the template;
- "Tried by hand:" or "**Not verified:**" of Verification says nothing (write "nothing" when all was done);
- "Tried by hand:" names a command that CI runs (`pnpm lint`, `build`, `test`, `quality`, `test:integration`, `load-test` and the like). Only commands are matched, a word list would flag a person who really ran the load test by hand, and Not verified is not matched at all.

Pull requests of `dependabot[bot]` are not checked (`EXEMPT_AUTHORS`). Whether a Release section is needed for a change in `packages/**` is not checked.
## Layout of added files

The `layout` job of `pr-checks.yml` runs `scripts/check-layout.ts` on the files that the pull request adds (`git diff --diff-filter=A` against the merge base with `origin/master`, plus untracked files) and is one of the `needs` of `required-checks`; `.claude/hooks/standards-gate.sh` runs the same script before Claude commits or pushes. It fails, with a line per problem, when an added file:

- is a `.ts` file whose name is not kebab-case;
- in `utils/`, a domain folder (`FUNCTION_FOLDERS` in `constants/function-folders.ts`), `middlewares/` or `classes/` is not exported by the `index.ts` next to it (tests, test helpers and index files are exempt);
- in `utils/` or a domain folder has more than one `export` line (a type next to the function counts, types belong in `types/`) or no `name.test.ts` next to it.

Existing files are not checked, they break these rules today (camelCase names, several exports, no test) and are cleaned up on their own. Changed or renamed-over files are not "added", so editing an old file never fails. The job checks out with `fetch-depth: 0` for the merge base.

## Merge queue

`master` only merges a pull request that is up to date with it and passed `required-checks`, so every merge leaves the other pull requests behind, and a pull request stacked on another cannot get auto-merge at all. Two workflows take care of both. Label a pull request `automerge`, or turn its squash auto-merge on, and it merges when its turn comes.

| Workflow | Script | What it does |
| --- | --- | --- |
| `automerge-label.yml` | `scripts/automerge-label.ts` | turns squash auto-merge on for every open pull request to `master` with the `automerge` label and takes the label off, so auto-merge that is turned off by hand stays off. Drafts and pull requests of forks are left alone |
| `rebase-auto-merge.yml` | `scripts/rebase-auto-merge.ts` | rebases the pull request whose auto-merge was enabled first, when it is behind `master`. The others wait for it |

Both run when `master` moves, when the checks of a pull request end, when they are started by hand, and on the events of a pull request that concern them (the label or the base for the first, auto-merge switched on or off for the second).

- A stacked pull request can be labelled right away. Once the one below it is merged, GitHub moves it to `master`, the label turns its auto-merge on, and the rebase starts its checks.
- When it cannot be rebased because the one below was squash merged, its own commits are replayed onto `master` and force pushed. The commits below are found by the pull requests GitHub knows for them, or by their author date and message among the last 30 closed pull requests.
- A call that GitHub answers with 429 is made again after the time of its `retry-after` header (5 seconds without one, 60 at most), 4 times in all. The commits of the closed pull requests are read one at a time.
- A first pull request that fails its checks or conflicts holds the ones behind it. Fix it, re-run the failed job, or turn its auto-merge off.
- GitHub refuses auto-merge for a pull request that can be merged right now. It keeps its label and the run says so: merge it by hand.
- Fetch before you work on a branch with auto-merge, as it may have been rebased.

Both need the repository secret `GH_REBASE_TOKEN`: a fine-grained personal access token of the owner for this repository with read and write access to Contents, Pull requests and Workflows (a rebase can move changes of `.github/workflows/`). `GITHUB_TOKEN` does not do, as what it pushes or merges starts no workflow. When the token expires, the runs fail with a 401 until the secret is replaced. The tools are built in a job without the secret (`tools-dist.yml`), and nothing of a pull request is installed or run.

Both scripts read `GH_TOKEN`, `GITHUB_REPOSITORY` (`owner/name`) and `GITHUB_API_URL` (defaults to https://api.github.com), and take the base branch as their argument (defaults to `master`). `rebase-auto-merge` runs in a checkout with the history of the repository.

## Merged local branches

`scripts/close-merged-branches.ts` lists the local branches whose pull request is merged, and deletes them with `--delete`; the `close-merged-branches` skill of Claude Code runs it. Pull requests are squash or rebase merged, so `git branch --merged` misses them. A branch goes only when all of this holds:

- GitHub has a merged pull request whose branch had the same name;
- the commit that merging it made is on `origin/<base>` (a stacked pull request that was only merged into the branch below does not count);
- every commit of the local branch is in the head of that pull request, or has an equal change there (`git cherry`), as after a rebase on GitHub; a merge commit of its own keeps the branch.

Everything else stays, with the reason: also the base, a branch checked out in a worktree, one that was pushed under another name and one without a pull request. Every deleted branch is printed with its commit, `git branch <name> <commit>` brings it back. It fetches with `--prune` first, and deletes nothing when a request fails.

```sh
GH_TOKEN="$(gh auth token)" GITHUB_REPOSITORY=owner/name node tools/dist/scripts/close-merged-branches.js [--delete] [base]
```

The environment is the one of the [merge queue](#merge-queue) scripts, the base defaults to `master`.

## Load tests

[k6](https://k6.io) scenarios against the example server, run on every pull request by the `Load test` workflow (a job of the branch build, after the lint, tests and build passed), on Linux, Windows and macOS. The scenarios are TypeScript that k6 runs itself (k6 1.0 or newer strips the types), the rest needs `pnpm build` first (`tools/dist`).

### Run locally

```sh
pnpm install
pnpm load-test           # builds, starts the example server, runs the example scenario and then the others, each on its own, stops the server
pnpm load-test 30s       # a longer example run (15s by default)
```

`scripts/load-test.ts` (`pnpm load-test` builds first) does what the workflow does, on one machine: it makes the certificate for `https://secure.localhost` (needs `openssl`, the HTTPS routes are left out without it),
starts the server on `PORT_HTTP` / `PORT_HTTPS` (8080 and 8443), warms it up, runs `example.ts`, `cpu.ts`, `binary.ts`, with the certificate `tls.ts`, and the scenarios below, each on its own, then starts the server again with 2 front processes for `fronts.ts`, and stops it. The exit code is 1 when a threshold fails.
The k6 summary is printed, and the log of the server is in a temporary folder, whose path is printed first.

It uses **the installed k6** when there is one, and otherwise **Docker** with the official [`grafana/k6`](https://hub.docker.com/r/grafana/k6) image (the version of the workflow, `k6Image` in `constants/load-test.ts`).

#### Installing k6 (preferred)

The scenarios are TypeScript that k6 runs itself, so k6 1.0 or newer is needed (the workflows use 1.2.2, set in `.github/actions/cache-k6`, which restores it from the cache of GitHub Actions and downloads it only when the cache has none; `k6-cache.yml` keeps that cache on master). Other systems and the release binaries: [Install k6](https://grafana.com/docs/k6/latest/set-up/install-k6/).

| System | Install |
| --- | --- |
| macOS | `brew install k6` |
| Windows | `winget install k6 --source winget`, or `choco install k6` |
| Debian, Ubuntu | add the repository, then `sudo apt-get install k6` (below) |
| Fedora, RHEL, CentOS | `sudo dnf install https://dl.k6.io/rpm/repo.rpm`, then `sudo dnf install k6` |
| Any (Linux, macOS, Windows) | the archive of a [release](https://github.com/grafana/k6/releases), with `k6` in the `PATH` |

```sh
## Debian, Ubuntu
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 \
  --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update && sudo apt-get install k6
```

Check it with `k6 version`.

#### Docker instead

With no k6 installed `pnpm load-test` runs `docker run --rm -i --network host -v tools/src/k6:/scripts:ro grafana/k6:<version> run ...` for you, so Docker is all that is needed.
The container shares the network of the host (`--network host`), so that it reaches the server on `localhost`. That works on Linux; on Docker Desktop (macOS, Windows)
it needs host networking to be enabled (Settings > Resources > Network, Docker Desktop 4.34 or newer), otherwise install k6. SELinux labels are switched off for the container (`--security-opt label=disable`), so no mount is refused on Fedora.
The container runs the scenarios on its own cores, so the numbers differ from the installed k6 a little, and an installed k6 is the one to compare with the workflow.

#### By hand

The same with the commands separate, for example to run one scenario or to pass other options (see the table below):

```sh
pnpm build
## optional, serves https://secure.localhost too, so the HTTPS and secure websocket routes can be tested
mkdir -p packages/node-webserver/.certificates/localhost
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=secure.localhost" -addext "subjectAltName=DNS:secure.localhost" \
  -keyout packages/node-webserver/.certificates/localhost/privkey.pem -out packages/node-webserver/.certificates/localhost/cert.pem

pnpm --filter @koeroesi86/node-webserver start:load-test &   # http on 8080, https on 8443, no access logs
k6 run -e HTTPS_PORT=8443 tools/src/k6/example.ts
```

The server also serves `lambda.localhost`, a `lambda` server running `examples/exampleLambda.js` in lambda processes, which the `lambda` route uses,
and `upload.localhost`, where `examples/upload/exampleWorker.js` reads the request body as a stream and answers with its size and sha256, which the `upload` route checks,
and `health.localhost`, whose worker answers `/health` and `/metrics` from the metrics the server gives to workers, which the `metrics` route checks.
The https port of the load test server has `http2` on, and the `http2` route requests `https://secure.localhost` and checks that k6 got `HTTP/2.0`.

### Big binary responses

`binary.ts` requests `web.localhost/binary/?size=786432` (`examples/binary/exampleWorker.js`: 768 KiB from the worker in a single message) with 10 users and checks every byte through the sha256, with a p95 of at most 100 ms. The comparison with the base runs it too, see below.
It runs on its own after the CPU bound one, and is left out of the comparison with the base: a base without the route would answer it with fast errors, and look better for it.
To see the difference to another build, give that build the route (a worker with the same name) and run the script against both servers.

### New TLS connections

`tls.ts` opens a new connection for every request (`noVUConnectionReuse`), so each request on `https://secure.localhost` is a full handshake on the front process (k6 does not resume TLS sessions), with 10 users.
Next to it 100 plain HTTP requests per second go to the worker route, and one user reads `health.localhost/metrics` every half second for how late the event loop of the server ran (`tls_server_event_loop_max_ms`).
The p95 of the plain requests and of the ones after a handshake may be at most 50 ms (`MAX_PLAIN_P95_MS`), the p95 of the handshake itself 100 ms (`MAX_HANDSHAKE_P95_MS`), and the workflow multiplies both with `P95_FACTOR`.
It runs when there is a certificate, on its own after the binary one, and is left out of the comparison with the base. Handshakes per second are the `http_reqs` of the `handshakes` scenario.

With the server on 3 cores and k6 on the fourth, three runs each (`taskset`, as in [Cores](#cores)):

| Certificate | Handshakes per second | Handshake median / p95 | Plain HTTP median / p95 |
| --- | --- | --- | --- |
| RSA 2048, 1 user instead of 10 (one run) | 410 | 1.2 ms / 1.8 ms | 1.3 ms / 2.6 ms |
| RSA 2048 (what the load test makes) | 670-720 | 8.5-9.0 ms / 12.5-13.4 ms | 5.5-5.9 ms / 8.5-9.6 ms |
| ECDSA P-256 | 970-1030 | 5.4-5.7 ms / 9.4-10.1 ms | 4.0-4.2 ms / 8.3-9.4 ms |

The handshakes take the event loop that serves every other request, so the plain requests are slower while they run, by less with an ECDSA certificate. Nothing in the cipher settings moved it either. Three runs of 10 seconds each, handshakes per second (RSA 2048 / ECDSA P-256): default 710-770 / 980-1000, `honorCipherOrder` 720-740 / 1000-1090, `TLS_AES_128_GCM_SHA256` first 760-780 / 990-1120,
`TLS_CHACHA20_POLY1305_SHA256` first 750-760 / 950-1060, `ecdhCurve: 'X25519'` instead of the default `X25519MLKEM768` 720-770 / 1020-1040. The runs of one setting differ by as much as the settings do. Only `maxVersion: 'TLSv1.2'` stood out, with 820-890 / 1110-1190.

```sh
k6 run -e HTTPS_PORT=8443 tools/src/k6/tls.ts
```

Options: `VUS`, `PLAIN_RATE`, `DURATION`, `MAX_PLAIN_P95_MS`, `MAX_HANDSHAKE_P95_MS`.

### Lambdas that fail

`lambda.ts` works the `lambda` server type where it can go wrong, against two servers of the load test configuration that run `examples/lambda-failures/exampleLambda.js` (`/ok`, `/slow?ms=`, `/crash`, `/throw`):

- **a crashing lambda** (`lambda-crash.localhost`, 1 user hits `/crash`): the request that was running on the lambda is answered with 502 and a generic body, while 2 users on the same server get 200 all the time,
- **overload** (`lambda-overload.localhost`, 8 users, 2 lambdas that need 1.5 seconds, `acquireTimeout` of half a second): every request is answered with 200 or 503, a 503 after the acquire timeout and less than `MARGIN_MS` (1000) later, none hangs (the scenario also fails when there was no 503 at all, or no 200),

It runs on its own after the binary one, is left out of the comparison with the base (a base without the servers answers with errors) and takes `DURATION` (10s) and `MARGIN_MS`.

```sh
k6 run tools/src/k6/lambda.ts
```

### Websocket flow control

`websocket.ts` works the flow control of websockets (`examples/websocket-flow/exampleWorker.js`, `web.localhost/websocket-flow/exampleWorker.js`) with 5 + 5 users and one that samples the memory of the server through `health.localhost/metrics`:
a **fast producer** sends 400 messages of 32 KiB (text and binary) in a burst to a worker that takes 2 ms for each, and has to get every one back, whole and in order; a **slow consumer** reads 200 messages of 64 KiB, one every 5 ms,
from a worker that sends them as fast as the client takes them, and has to get all of them in order and the close of the worker. The memory the server holds outside of the heap (where the messages wait) may not exceed 100 MiB at any time
(`ws_flow_server_external_mib`, `MAX_EXTERNAL_MIB`): it peaked at 50-70 MiB with the flow control, and at 175-195 MiB with the window towards the worker taken out. It runs on its own and is left out of the comparison with the base (`binary.ts` is compared, see below).

```sh
k6 run tools/src/k6/websocket.ts
```

Options: `PRODUCED_MESSAGES`, `WORKER_DELAY_MS`, `FLOOD_MESSAGES`, `CONSUMER_DELAY_MS`, `VUS`, `DURATION`, `MAX_EXTERNAL_MIB`.

### Table of routes

`routes.ts` asks for the same worker (`examples/routes/exampleWorker.js`) in two ways, with 10 users and a path that was not asked for before in every request: `routed` through the table of routes of `routes.localhost`,
where `/items/<id>` is the last of 401 routes (200 paths and 200 patterns before it, and anything else is answered with 404 by the server), and `probed` through the files under the root of `web.localhost` (`/routes/<id>`),
which asks the file system about the new path. Both have a p95 of at most 50 ms (`MAX_P95_MS`), and the two side by side in the summary show whether matching the table costs more than the probe it replaces.
Like `binary.ts` it runs on its own and is left out of the comparison with the base, which has no table of routes.

```sh
k6 run tools/src/k6/routes.ts
```

### Table of routes of lambdas

`lambda-routes.ts` asks for the same handler of one file (`examples/lambda-routes/exampleLambda.js`) in two ways, with 4 users and an id that was not asked for before in every request: `routed` through the table of routes of `lambda-routes.localhost`, where `/items/<id>` is the 401st of 402 routes
(200 paths and 200 patterns come before it), and `single` as the only lambda of `lambda-single.localhost`, which has no table. `orders` asks `lambda-routes.localhost/orders`, another handler of the file in a pool of its own. The three have a p95 of at most 50 ms (`MAX_P95_MS`),
and `routed` and `single` side by side in the summary show whether matching the table costs anything noticeable next to the invocation. Like `routes.ts` it runs on its own and is left out of the comparison with the base, which has no table of routes.

```sh
k6 run tools/src/k6/lambda-routes.ts
```

### Big downloads

`download.ts` downloads `web.localhost/download/?mib=32` (`examples/download/exampleWorker.js`: 32 MiB with a `Content-Length`, generated while it is sent) with 8 users at once. A body that big is what the server hands to the worker (`handOffResponses`, 8 MiB by default in `node-worker-express`),
which writes it to the client itself, so the front process does not carry the bytes. Every download is checked whole (size and one byte of the first, the middle and the last MiB), and its speed is the metric `download_mb_per_s`, with a floor on the slowest tenth (`MIN_MB_PER_S`, 50, which the workflow divides by `P95_FACTOR`).
`REQUIRE_HANDOFF=1` (the workflow and `pnpm load-test` set it) also requires that more than half of the requests after the first of a user opened a new connection (`download_new_connection`, from `timings.connecting` above 0; k6 does not show the `Connection: close` of a handed over response in its headers), which only a handed over response causes, so that the scenario fails when the handoff stops happening. Not all of them: on Windows 23% of the requests read a connecting time of 0 with the handoff working.
The floor is far below what a build measures (a 4 core box: about 1,100 MB/s for one download and 3,400 MB/s for 8 at once with the handoff, against 760 MB/s for 8 without it), as it has to hold on any runner: it catches a collapse, the new connection check catches the handoff going away.
It runs on its own after the routes one, and is left out of the comparison with the base, which has no such route.

```sh
k6 run -e REQUIRE_HANDOFF=1 tools/src/k6/download.ts
```

Options: `MIB`, `VUS`, `DURATION`, `MIN_MB_PER_S`, `REQUIRE_HANDOFF`.

### Big uploads

`big-upload.ts` posts 16 MiB (`MIB`) with a `Content-Length` to `web.localhost/upload/` (`examples/upload/exampleWorker.js`: answers with the size and sha256 of what it received) with 8 users at once, the request side of the downloads one. The load test server switches
`handOffRequests` on for its worker servers (8 MiB, `HAND_OFF_REQUESTS` overrides it, 0 turns it off), which makes the worker read the body from the client itself, so the front process does not carry the bytes. Every upload is checked by the size and the sha256 in the answer,
and its speed is the metric `big_upload_mb_per_s`, with a floor on the slowest tenth (`MIN_MB_PER_S`, 50, which the workflow divides by `P95_FACTOR`). `REQUIRE_HANDOFF=1` (the workflow and `pnpm load-test` set it) also requires that more than half of the requests
after the first of a user opened a new connection (`big_upload_new_connection`, from `timings.connecting` above 0), which only a handed over request causes as the worker closes the connection after its response. It runs on its own after the downloads one and is left out of the comparison with the base.
The speed floor is a guess until the first runs of the pipeline show what the runners reach.

```sh
k6 run -e REQUIRE_HANDOFF=1 tools/src/k6/big-upload.ts
```

Options: `MIB`, `VUS`, `DURATION`, `MIN_MB_PER_S`, `REQUIRE_HANDOFF`.

### Several front processes

`fronts.ts` runs against a server with 2 front processes (`FRONT_PROCESSES=2`, see `frontProcesses` in the [README of the server](../packages/node-webserver/README.md#front-processes)): the worker and lambda routes, and with a certificate the https one,
on connections that are kept and on new ones, which the primary hands to the fronts in turn. It fails on a failed request, like the others. Its p95 limit (`MAX_P95_MS`, 500 ms, times `P95_FACTOR` in the workflow) only catches a collapse:
how the throughput scales with the fronts does not show on the runners, which have too few cores, and is measured on a larger machine. The workflow and `pnpm load-test` stop the server of the other scenarios and start it again for this one, and leave it out of the comparison with the base.

The load test server runs behind a primary also with one front, which its configuration sets for every other scenario, so the comparison with a base that ran it in one process shows what the primary costs.

```sh
FRONT_PROCESSES=2 pnpm --filter @koeroesi86/node-webserver start:load-test &
k6 run -e HTTPS_PORT=8443 tools/src/k6/fronts.ts
```

### CPU bound worker

`cpu.ts` sends requests at a fixed rate to `examples/cpu/exampleWorker.js`, a worker that hashes in a loop, about 9 ms of a core per request. The rate is higher than one worker can follow
(about 110 requests per second), so the run only passes when the requests are spread over several workers. Run it on its own, as other traffic takes the cores that the workers need:
`WORKERS_PER_PATH=1` on the server fails it, with latencies of seconds and dropped requests.

```sh
k6 run tools/src/k6/cpu.ts
```

### Options

| Where | Name | Default | |
| --- | --- | --- | --- |
| server | `PORT_HTTP`, `PORT_HTTPS` | 8080, 8443 | ports of the server |
| server | `WORKERS_PER_PATH` | CPU cores | workers started per path, 1 reproduces the single worker bottleneck |
| server | `FRONT_PROCESSES` | 1 | front processes, more than 1 leaves out the `child` server |
| server | `ACCESS_LOGS` | not set | `1` turns the access logs on (the `info` and `success` levels), to measure the logger on the path of every request |
| k6 | `BASE_URL` | `http://localhost:8080` | |
| k6 | `HTTPS_PORT` | not set | enables the HTTPS and secure websocket routes |
| k6 | `VUS`, `WS_VUS`, `DURATION` | 20, 10, 30s | HTTP and websocket virtual users, duration |
| k6 | `MIN_REQUEST_RATE` | 1000 | requests per second the whole run has to reach |
| compare | `MAX_THROUGHPUT_DROP`, `MAX_P95_INCREASE`, `MAX_CPU_P95_INCREASE`, `MIN_P95_DIFFERENCE_MS` | 0.15, 0.5, 0.3, 5 | limits of the comparison with the base |
| k6 (`cpu.ts`) | `CPU_RATE`, `MAX_P95_MS` | 150, 100 | requests per second for the CPU bound worker, and the p95 allowed (the workflow runs it at 100 on Linux, see the notes in `load-test.yml`) |

### Cores

The workflow gives the server and k6 cores of their own (`taskset`), so that they do not take cores from each other and the results depend less on how the runner schedules them: k6 gets one core in four (at least one),
the server the rest, which is 3 and 1 on the 4 core runners of public repositories. The pools of the server size themselves after the cores it may use, and the throughput floor is 250 requests per second for each of its cores.
Two cores for the server were not enough for the lambda route (a p95 of 140-160 ms), k6 uses about 70% of its core. To try the same locally, on a machine with 4 cores:

```sh
taskset -c 0-2 pnpm --filter @koeroesi86/node-webserver start:load-test &
taskset -c 3 k6 run -e HTTPS_PORT=8443 tools/src/k6/example.ts
```

### Comparison with the base

The absolute thresholds catch a collapse, not a slowdown, and the machines of shared runners differ too much from run to run to compare numbers of different runs: the same code has run at 3,300 and 4,600 requests per second.
So on a pull request the workflow also builds the base (the commit it is merged into) next to the pull request, and measures both **in the same job**, one at a time, alternating, three runs of 15 seconds each (`scripts/compare-with-base.ts`, with the logic in `compare/compare-with-base.ts`).
Both sides run the load test of the pull request against their own server, so that the load is the same. Then `compare/compare-summaries.ts` takes the median of the runs of each side and shows the change in the job summary:

- **throughput** is judged: a pull request with more than 15% less requests per second than the base fails (`MAX_THROUGHPUT_DROP`, 0.15),
- **the p95 of a route** is judged with wide limits, 50% and 5 milliseconds higher (`MAX_P95_INCREASE` 0.5, `MIN_P95_DIFFERENCE_MS` 5). The load is a fixed number of users, so a build that is faster gets more requests through
  every route, which makes the routes compete for the cores: the p95 of one route can rise while the build is better. The limits only catch a route that got much slower,
- a route that the base cannot serve (the pull request added it, which the checks per route show) is listed with n/a and not judged, and its requests (`http_reqs{route:...}` of `example.ts`) are taken out of the throughput of both sides: the fast errors of the base would count as throughput, and the work of the pull request as a loss. The row then says so,
- the p95 of all requests and the connect time of the websocket are shown, not judged,
- **warm-up**: before the measuring of every run the server is warmed up (`load-test/warm-up-server.ts`). Each endpoint in `constants/warm-up.ts` (the worker, static, CPU, stream, binary, lambda, compressed, upload and health servers) is polled until it answers with anything but a server error, which starts its worker, and then gets 20 more requests. The first seconds of a run would otherwise measure the start of the workers, which differs between versions on purpose (for example the pre-started static worker). An endpoint that does not answer in time (the base may lack a server of the pull request) is reported in the log and the run goes on. The WebSocket and the secure server are not warmed up,
- **the CPU bound run** (`cpu.ts`, 10 seconds after every run of the example load test, on the same server) is compared as well. It has a fixed arrival rate, so its latency does not depend on how fast the other routes are,
  and tighter limits hold: a p95 more than 30% and 5 milliseconds higher fails (`MAX_CPU_P95_INCREASE`, 0.3), and so does a build that drops more requests than the base (30% and 10 requests more, as the count moves by tens between runs of the same code near saturation). A base without the CPU bound worker is listed with n/a and not judged.
  Its p95 is a regression only when the lowest run of a side and the median of its runs are both beyond the limit. At a fixed arrival rate the machine can only slow a run down, so a slower build is slower in every run; the lowest run alone is the fastest the machine allowed, but one lucky run of the base made unchanged code look twice as slow (104 ms against 250-290 ms in all runs of the head, a Linux runner near saturation, #268), while the median alone once came out 43 against 73 ms with the same server on both sides.
  The duration is the fifth argument of `compare-with-base.js`.
- **the binary run** (`binary.ts`, with 10 users, after the CPU bound run of every round; its duration, 10 seconds, is the sixth argument of `compare-with-base.js`) is compared as well: its p95 is judged like a route (50% and 5 milliseconds higher fails), a gain only shows in the row. A base without the route answers with errors, which fail the checks of the scenario, and is listed with n/a and not judged,
- **routes served by one side only**: the warm-up also records the status each side answers per endpoint. When they differ (for example a 404 on the base for a route the pull request added), the summary lists them under "Not served alike". It does not fail: a pull request may add a route, but a scenario that works a route for one side only skews the numbers, so it belongs in a script of its own (like `binary.ts`) and not in `example.ts`,
- **runs**: the third argument of `compare-with-base.js`. The workflow uses 3 on Ubuntu and 5 on macOS and Windows (`comparison-rounds`), where the same side varied by a factor of 3 between runs and the median needs more of them.

Same code on both sides measured within 2% of each other with runs that varied by 1-2%, while 0.2 milliseconds of extra work for every request (47% less throughput) failed it. The comparison needs a load test in the base:
for the pull request that adds the load test, and while the base cannot be built, the summary says there is nothing to compare with. Locally, with checkouts of both (`git worktree add ../base master`, install and build each), and the cores split as in the workflow:

```sh
SERVER_PREFIX='taskset -c 0-2' K6_PREFIX='taskset -c 3' node tools/dist/scripts/compare-with-base.js ../base . 3 15s 10s
```

`SERVER_ENV` (`NAME=value NAME=value`) is added to the environment of both servers, `MAIN_ONLY=1` leaves out the CPU bound and the binary runs, and `RESULTS_DIRECTORY` (default `compare-results`) is where the results go.
On Ubuntu the workflow runs the comparison a second time with `SERVER_ENV=ACCESS_LOGS=1 MAIN_ONLY=1` (`compare-results-access-logs/`), so that the logger shows in the numbers. It is informational, does not fail the job, and only runs when the base knows `ACCESS_LOGS`,
as a base that does not would run without access logs and the difference would not be about the logger.

The results are in `compare-results/`, the exit code is 1 on a regression. The table of each attempt (the comparison is made once more when it fails) is in `compare-summary-attempt-1.md` and `-2.md` of the results artifact, so that a row that failed in the first attempt can be read afterwards: the job log keeps only the last one. Each run also shows the processor of the runner and how much of the time it was held back by its host (steal time) in the job summary, which explains runs that are slow for no reason of the code.

To count how often a row of the comparison fails over many runs (for the limits of #268), download the results of the runs and let `scripts/count-failed-attempts.ts` read the `compare-summary-attempt-<n>.md` of every attempt below a folder:

```sh
for run in <run id> <run id>; do gh run download "$run" -p 'load-test-results-*' -D "results/$run"; done
node tools/dist/scripts/count-failed-attempts.js results
```

It prints how many attempts failed, and per row how often it failed, how often it was the only one to fail, and what the base and the pull request measured then.

### Runners that fail

A shared runner is sometimes never assigned, or lost in the middle of a job. `retry-load-tests.yml` runs the failed jobs again (`scripts/retry-load-tests.ts`), once the run has ended, up to the third attempt. It does so only when all that failed are load test jobs (and `required-checks`, which fails with them) that were cancelled or got no runner, without a step that failed.

A run that was cancelled as a whole (by hand or by a newer one), or that a newer run of its branch replaced, is left alone, and so is one with any other failure: GitHub can only run all failed jobs of a run again. The workflow runs from `master`, so a change to it shows after it is merged.

### Thresholds

They were calibrated on the 4 core GitHub runners of public repositories (see the notes in `example.ts`) and are about twice the worst
value seen there. Private repositories run on 2 cores, and a different core count or user count needs different values.
The workflow scales the throughput floor with the core count of the runner.

`scripts/summary.ts` turns the k6 summary export into the job summary of the workflow, `scripts/runner.ts` describes the runner (`snapshot` before and after the test, then `report`), and `scripts/compare.ts` compares summary exports that exist already (`--base a.json b.json --head c.json d.json [--base-cpu ...] [--head-cpu ...]`). The default limits of the comparison are in `constants/comparison-limits.ts`.

### Windows and macOS

The workflow runs the same steps on the three systems (bash, also on Windows), with what differs set in its matrix, as the other systems are slower at starting processes and their runners have less to share:

- there is no `taskset`, so the server and k6 share the cores instead of having cores of their own, and the throughput floor is lower for each core (`requests-per-core`),
- the p95 of the routes is allowed to be higher (`P95_FACTOR` multiplies all of them, `P95_OVERRIDES` of `example.ts` sets some, for example the lambdas, which are processes, the time to connect a websocket, and the `secure` route on macOS, which measured 13-44 ms there, too close to the 40 ms of the factor), and the CPU bound run has its own p95, rate and number of dropped requests it may have (`MAX_P95_MS`, `CPU_RATE`, `MAX_DROPPED`),
- the limits of the comparison with the base are wider (`MAX_THROUGHPUT_DROP` and the others in the table above), as the same code measured up to 40% apart there. They still catch a collapse,
- the comparison fails the job there too, as on Linux, and is made once more when it fails (the summary shows both attempts): noise on a shared runner rarely fails twice, a slowdown of the code does. It used to be informational (issue #54) after a few runs that were far apart. Seven pull requests that do not touch the request path (October 2026) passed it on both systems with the wider limits: the medians of the throughput were within −5.3%..+3.9% on Windows and −6.2%..+14.7% on macOS (limit 40%), and the p95 of a route at most +72% on Windows (limit +100%) and +30% on macOS. What the earlier pull requests showed:
  - on Windows the first run of the comparison (always the base) measured 3 to 7 times the throughput of the other nine (4,385 to 10,818 req/s against 1,250 to 2,750), in every one of them. The step that stopped the server of the single run before it ended the server only: its 53 workers and lambdas stayed. Since that step ends the whole tree (`taskkill /T`) the first run is like the others (1,479 req/s, the runs within 1,214-1,542). Each run of the comparison logs its share of failed requests and checks, its slowest route and (on Linux) the steal time, which tells such a run apart. The lambdas are the slowest route there (a p95 of 540-700 ms, against 15-40 ms on Linux and macOS, see issue #38),
  - the lambda route of Windows needs no limit of its own: the comparison judges the p95 of every route, the lambdas included (+100% and 15 ms), and over 30 runs of three pull requests (October 2026) it was 270-368 ms, the slowest route in every run. Its p95 is wide, but the spread is well inside the 100% allowed, and the throughput limit does not hide it (a slower lambda also lowers the throughput there),
  - the limits stay as they are (`MAX_THROUGHPUT_DROP=0.4`, `MAX_P95_INCREASE=1`, `MAX_CPU_P95_INCREASE=1`): the single runs of the same code still differ by more (a CPU bound p95 of 114-1,525 ms against about 25 ms in one run, which the lowest p95 of each side absorbs), so tightening them would fail on noise. Tighten them only with a new series of runs that shows a smaller spread,
  - on macOS the runs of the same side differ by up to 2.5 times (1,200 to 3,086 req/s), the medians of unchanged code moved between −18% and +18%, and the p95 of the CPU bound run by up to +57%,
  - on Linux the medians stayed within 6% and the p95 of the CPU bound run within 15%, while it is 9-14 ms on some runners and 24-37 ms on others.

On Windows a process that is killed leaves the processes it started behind, which keep the handles of the step open and the step from finishing, so `stopProcess` ends the whole tree there (`taskkill /T`), and so does the step of the workflow that stops the server before the comparison. The comparison step took about 5 minutes in every one of those runs, it has not hung again.
