# ENARM Web Application

## Project Description

This project is a web application designed to help users prepare for the ENARM exam. It includes features such as user authentication, exam simulations, case studies, and progress tracking.

## Installation

To install the project dependencies, navigate to the project directory in your terminal and run:

```bash
npm install
```

Alternatively, if you are using Yarn:

```bash
yarn install
```

## Running the Project

To start the development server and run the project locally, use the following command:

```bash
npm start
```

Or, if you are using Yarn:

```bash
yarn start
```

This will typically open the application in your default web browser at `http://localhost:3000`.

## Configuration

### Google Analytics

*   **GA ID:** `UA-2989088-15`
*   **Location:** The Google Analytics ID is configured in the file `src/components/AnalyticsTracker.js`.

### Facebook Integration

*   **Facebook App ID:** `401225480247747`
*   **Location:** The Facebook App ID is configured in the file `src/components/facebook/FacebookLoginContainer.js`. It is also used as a prop in the `src/components/facebook/FacebookComments.js` component.

## Deployment

Production deployments run via `.github/workflows/deploy.yml` on pushes to `master` using the `producto` GitHub Actions environment.

### Provisioning `SSH_KNOWN_HOSTS`

The deploy workflow verifies the production server's SSH host key with `-o StrictHostKeyChecking=yes -o UserKnownHostsFile=~/.ssh/known_hosts` instead of running `ssh-keyscan` at deploy time. Before deploying (or whenever the production server rotates its SSH host key), generate and verify the pinned `known_hosts` entry once out of band:

```bash
# 1. Fetch the production host's public SSH key(s) on REMOTE_PORT
ssh-keyscan -p <REMOTE_PORT> <REMOTE_HOST> > /tmp/deploy_known_hosts

# 2. Print fingerprints and verify them against the server's known host key fingerprint
#    (e.g., via hosting panel or running `ssh-keygen -lf /etc/ssh/ssh_host_*_key.pub` on the server)
ssh-keygen -lf /tmp/deploy_known_hosts
```

Once the fingerprint matches the production server's host key, copy the contents of `/tmp/deploy_known_hosts` into the `SSH_KNOWN_HOSTS` secret in the **`producto`** GitHub Actions environment (**Settings → Environments → producto → Environment secrets**), and remove the temporary file. If `SSH_KNOWN_HOSTS` is unset or empty, the deploy job fails fast before `rsync`.

## Stitch (ENARM V2 Design)

*   **Stitch Project ID:** `6526373873470249380`
*   **Canvas:** [Open in Stitch Canvas](https://stitch.google.com/projects/6526373873470249380)
*   **Device type:** Mobile (Material Design 3, dark, Lexend)

### Setup

The repo is bound to the project above via `.stitch.json` in the repo root
(only the project ID — never commit credentials from `~/.stitch/`).

```bash
# 1. Install the Stitch CLI (see the official Stitch CLI docs) and sign in
stitch login

# 2. Verify auth + Canvas access
stitch status --json
stitch status --flow=design --json   # flow state, next action, bound project

# 3. Bind this repo to the ENARM V2 project (writes ./.stitch.json)
stitch config set project 6526373873470249380
stitch config get project            # -> { "project": "6526373873470249380" }

# 4. Inspect the design
stitch url project 6526373873470249380
stitch get project 6526373873470249380 --json
stitch find screens --project 6526373873470249380 --fields id,title --format json --limit 100
```

Notes:

*   `stitch status --flow=design` currently reports `NEEDS_DESIGN_MD`:
    the next setup step is authoring a `DESIGN.md` and uploading it with
    `stitch upload design DESIGN.md`.
*   Screens in Stitch are the design source for V2 pages in `src/v2/pages/`;
    not every Stitch screen is implemented yet (mostly admin screens).

## ENARM V2 Progress

We are currently upgrading the platform to V2 using Material Design 3.
- [x] Core MD3 Theme
- [x] V2 Dashboard
- [x] V2 Exam & Session Summary
- [x] V2 Profile & Onboarding
- [x] V2 Contribution Flow
- [x] V2 National Leaderboard
- [x] V2 Case Study (New)
- [x] V2 Messaging (New)
- [x] V2 Subscription Management (New)
- [x] V2 Image Bank (New)
- [x] V2 Flashcard Study (New)
- [x] V2 Knowledge Base (New)
- [x] V2 Error Review (New)

Check `planv2.md` for the full implementation strategy and `backend_tasks.md` for API requirements.
