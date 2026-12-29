/**
 * MediEasy — Jenkins Pipeline
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Branch strategy:
 *
 *  feature/* | fix/* | chore/* | docs/* | test/*
 *    → Checkout → Install → Lint → Test (frontend + backend)
 *    → NO build (save time on short-lived branches)
 *
 *  dev
 *    → Checkout → Install → Lint → Test → Build
 *    → Represents integration branch; every merge is verified end-to-end
 *
 *  main
 *    → Checkout → Install → Lint → Test → Build → Archive artefact
 *    → Production-ready; build output stored as a Jenkins artefact
 *
 * To add this pipeline to Jenkins:
 *   New Item → Pipeline → Pipeline script from SCM → Git
 *   Branch specifier: **  (all branches)
 *   Script Path: Jenkinsfile
 */

pipeline {
  agent any

  options {
    timeout(time: 20, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '15'))
  }

  environment {
    NODE_ENV = 'test'
    CI       = 'true'
    PATH     = "/opt/homebrew/bin:${env.PATH}"
  }

  stages {

    // ── 1. Checkout ──────────────────────────────────────────────────────
    stage('Checkout') {
      steps {
        checkout scm
        sh 'node --version'
        sh 'npm --version'
        echo "▶ Branch: ${env.BRANCH_NAME ?: 'unknown'} | Build #${env.BUILD_NUMBER}"
      }
    }

    // ── 2. Install (parallel) ────────────────────────────────────────────
    stage('Install') {
      parallel {
        stage('Frontend deps') {
          steps {
            sh 'npm ci --legacy-peer-deps'
          }
        }
        stage('Backend deps') {
          steps {
            dir('backend') {
              sh 'npm ci'
            }
          }
        }
      }
    }

    // ── 3. Lint ──────────────────────────────────────────────────────────
    // Runs on ALL branches — warnings visible, never blocks.
    stage('Lint') {
      steps {
        sh 'npm run lint || true'
      }
      post {
        always {
          echo '📋 Lint complete — review warnings above.'
        }
      }
    }

    // ── 4. Tests (parallel) ──────────────────────────────────────────────
    // Runs on ALL branches.
    stage('Test') {
      parallel {
        stage('Frontend — Vitest') {
          steps {
            sh 'npm run test:ci'
          }
          post {
            always {
              archiveArtifacts artifacts: 'coverage/**', allowEmptyArchive: true
            }
          }
        }
        stage('Backend — Jest') {
          steps {
            dir('backend') {
              sh 'npm run test:ci'
            }
          }
          post {
            always {
              archiveArtifacts artifacts: 'backend/coverage/**', allowEmptyArchive: true
            }
          }
        }
      }
    }

    // ── 5. Build ─────────────────────────────────────────────────────────
    // Runs only on dev and main — skipped on feature branches.
    stage('Build') {
      when {
        anyOf {
          branch 'dev'
          branch 'main'
          branch pattern: 'release/*', comparator: 'GLOB'
        }
      }
      steps {
        sh 'npm run build'
        echo '✅ Production build complete.'
      }
      post {
        success {
          archiveArtifacts artifacts: 'dist/**', fingerprint: true
        }
      }
    }

    // ── 6. Archive (main only) ───────────────────────────────────────────
    // Tags the build as a release candidate artefact only on main.
    stage('Archive Release') {
      when {
        branch 'main'
      }
      steps {
        echo "🚀 Release candidate — Build #${env.BUILD_NUMBER} from main"
        archiveArtifacts artifacts: 'dist/**', fingerprint: true
      }
    }

  } // end stages

  post {
    success {
      echo "✅ PASSED — ${env.BRANCH_NAME ?: 'branch'} #${env.BUILD_NUMBER}"
    }
    failure {
      echo "❌ FAILED — ${env.BRANCH_NAME ?: 'branch'} #${env.BUILD_NUMBER}"
    }
    unstable {
      echo "⚠️ UNSTABLE — ${env.BRANCH_NAME ?: 'branch'} #${env.BUILD_NUMBER}"
    }
    always {
      cleanWs()
    }
  }
}
