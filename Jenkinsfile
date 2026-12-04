pipeline {

    agent {
        label 'rootless-user-agent'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    environment {
        REPO_URL = 'https://github.com/raveeshajayamaha/DevOps--Job-Recruitment-System.git'
        PROJECT_BRANCH = 'team-integration'
    }

    stages {

        // ==========================================
        // STAGE 1: AGENT VERIFICATION
        // ==========================================

        stage('Agent Verification') {
            steps {
                echo 'Checking Jenkins Agent and Docker...'

                sh 'whoami'
                sh 'git --version'
                sh 'docker --version'
                sh 'docker compose version'
            }
        }


        // ==========================================
        // STAGE 2: GITHUB CHECKOUT
        // ==========================================

        stage('GitHub Checkout') {
            steps {
                echo 'Checking out project source code...'

                git branch: 'team-integration',
                    url: 'https://github.com/raveeshajayamaha/DevOps--Job-Recruitment-System.git'

                sh 'ls -lah'
            }
        }


        // ==========================================
        // STAGE 3: FRONTEND DEPENDENCIES
        // ==========================================

        stage('Frontend Dependencies') {
            steps {
                echo 'Installing frontend dependencies...'

                sh '''
                    docker run --rm \
                    -v "$WORKSPACE/frontend:/app" \
                    -w /app \
                    node:24-bookworm \
                    npm ci
                '''
            }
        }


        // ==========================================
        // STAGE 4: FRONTEND LINT
        // ==========================================

        stage('Frontend LINT')
        {
            steps {
                echo 'Running frontend lint...'

                sh '''
                    docker run --rm \
                    -v "$WORKSPACE/frontend:/app" \
                    -w /app \
                    node:24-bookworm \
                    npm run lint
                '''
            }
        }


        // ==========================================
        // STAGE 5: FRONTEND BUILD
        // ==========================================

        stage('Frontend Build') {
            steps {
                echo 'Building frontend...'

                sh '''
                    docker run --rm \
                    -v "$WORKSPACE/frontend:/app" \
                    -w /app \
                    node:24-bookworm \
                    npm run build
                '''
            }
        }


        // ==========================================
        // STAGE 6: BACKEND DEPENDENCIES
        // ==========================================

        stage('Backend Dependencies') {
            steps {
                echo 'Installing backend dependencies...'

                sh '''
                    docker run --rm \
                    -v "$WORKSPACE/backend:/app" \
                    -w /app \
                    node:22-bookworm \
                    npm ci
                '''
            }
        }


        // ==========================================
        // STAGE 7: BACKEND INTEGRATION TESTS
        // ==========================================

        stage('Backend Integration Tests') {
            steps {
                echo 'Starting isolated MongoDB and Backend testing environment...'

                sh '''
                    set -eu

                    CI_NETWORK="jobrecruit-ci-${BUILD_NUMBER}"
                    CI_MONGO="jobrecruit-mongo-${BUILD_NUMBER}"
                    CI_BACKEND="jobrecruit-backend-${BUILD_NUMBER}"

                    JWT_SECRET="ci-only-secret-not-for-production-build-${BUILD_NUMBER}"

                    cleanup() {
                        echo "Cleaning up temporary CI environment..."

                        docker logs "$CI_BACKEND" 2>/dev/null || true

                        docker rm -f "$CI_BACKEND" "$CI_MONGO" \
                            >/dev/null 2>&1 || true

                        docker network rm "$CI_NETWORK" \
                            >/dev/null 2>&1 || true
                    }

                    trap cleanup EXIT

                    echo "Creating isolated Docker network..."

                    docker network create "$CI_NETWORK"

                    echo "Starting temporary MongoDB..."

                    docker run -d \
                        --name "$CI_MONGO" \
                        --network "$CI_NETWORK" \
                        --network-alias mongo \
                        mongo:7

                    echo "Waiting for MongoDB..."

                    MONGO_READY=0

                    for i in $(seq 1 30); do

                        if docker exec "$CI_MONGO" \
                            mongosh --quiet \
                            --eval 'db.adminCommand("ping").ok' \
                            2>/dev/null | grep -q 1; then

                            MONGO_READY=1
                            break
                        fi

                        sleep 2
                    done

                    if [ "$MONGO_READY" -ne 1 ]; then
                        echo "MongoDB failed to become ready."
                        docker logs "$CI_MONGO" || true
                        exit 1
                    fi

                    echo "MongoDB is ready."

                    echo "Starting Backend API..."

                    docker run -d \
                        --name "$CI_BACKEND" \
                        --network "$CI_NETWORK" \
                        --network-alias backend \
                        -v "$WORKSPACE:/workspace" \
                        -w /workspace/backend \
                        -e MONGODB_URI="mongodb://mongo:27017/jobrecruit_ci" \
                        -e JWT_SECRET="$JWT_SECRET" \
                        -e PORT=5000 \
                        -e FRONTEND_URL="http://localhost:5173" \
                        node:22-bookworm \
                        node server.js

                    echo "Waiting for Backend API..."

                    API_READY=0

                    for i in $(seq 1 30); do

                        if docker exec "$CI_BACKEND" node -e "
                            fetch('http://localhost:5000/api/test')
                              .then(async r => {
                                const data = await r.json();
                                if (!r.ok || !data.success) process.exit(1);
                              })
                              .catch(() => process.exit(1));
                        "; then

                            API_READY=1
                            break
                        fi

                        sleep 2
                    done

                    if [ "$API_READY" -ne 1 ]; then
                        echo "Backend API failed to become ready."
                        docker logs "$CI_BACKEND" || true
                        exit 1
                    fi

                    echo "Backend API and MongoDB are ready."

                    echo "Running six backend integration test suites..."

                    docker run --rm \
                        --network "$CI_NETWORK" \
                        -v "$WORKSPACE:/workspace" \
                        -w /workspace/backend \
                        -e MONGODB_URI="mongodb://mongo:27017/jobrecruit_ci" \
                        -e JWT_SECRET="$JWT_SECRET" \
                        -e API_TEST_URL="http://backend:5000/api" \
                        -e AUTH_TEST_URL="http://backend:5000/api" \
                        -e JOB_TEST_URL="http://backend:5000/api" \
                        -e APPLICATION_TEST_URL="http://backend:5000/api" \
                        -e INTERVIEW_TEST_URL="http://backend:5000/api" \
                        -e JOB_BROWSER_MODULE="" \
                        node:22-bookworm \
                        npm test

                    echo "All backend integration tests passed."
                '''
            }
        }


        // ==========================================
        // STAGE 8: DOCKER BACKEND IMAGE BUILD
        // ==========================================

        stage('Docker Backend Image Build') {
            steps {
                echo 'Building Backend Docker image...'

                sh '''
                    docker build \
                        -t job-recruitment-backend:build-${BUILD_NUMBER} \
                        ./backend
                '''
            }
        }


        // ==========================================
        // STAGE 9: DOCKER FRONTEND IMAGE BUILD
        // ==========================================

        stage('Docker Frontend Image Build') {
            steps {
                echo 'Building Frontend Docker image...'

                sh '''
                    docker build \
                        --build-arg VITE_API_URL=/api \
                        -t job-recruitment-frontend:build-${BUILD_NUMBER} \
                        ./frontend
                '''
            }
        }


        // ==========================================
        // STAGE 10: PUSH IMAGES TO DOCKER HUB
        // ==========================================

        stage('Docker Hub Push') {
            steps {
                echo 'Pushing Frontend and Backend images to Docker Hub...'

                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-credentials',
                        usernameVariable: 'DOCKERHUB_USERNAME',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )
                ]) {
                    sh '''
                        set -eu
                        set +x

                        trap 'docker logout >/dev/null 2>&1 || true' EXIT

                        echo "$DOCKERHUB_TOKEN" | docker login \
                            --username "$DOCKERHUB_USERNAME" \
                            --password-stdin

                        BACKEND_LOCAL="job-recruitment-backend:build-${BUILD_NUMBER}"
                        FRONTEND_LOCAL="job-recruitment-frontend:build-${BUILD_NUMBER}"

                        BACKEND_REPO="$DOCKERHUB_USERNAME/job-recruitment-backend"
                        FRONTEND_REPO="$DOCKERHUB_USERNAME/job-recruitment-frontend"

                        echo "Tagging Backend image..."
                        docker tag "$BACKEND_LOCAL" "$BACKEND_REPO:build-${BUILD_NUMBER}"
                        docker tag "$BACKEND_LOCAL" "$BACKEND_REPO:latest"

                        echo "Tagging Frontend image..."
                        docker tag "$FRONTEND_LOCAL" "$FRONTEND_REPO:build-${BUILD_NUMBER}"
                        docker tag "$FRONTEND_LOCAL" "$FRONTEND_REPO:latest"

                        echo "Pushing Backend images..."
                        docker push "$BACKEND_REPO:build-${BUILD_NUMBER}"
                        docker push "$BACKEND_REPO:latest"

                        echo "Pushing Frontend images..."
                        docker push "$FRONTEND_REPO:build-${BUILD_NUMBER}"
                        docker push "$FRONTEND_REPO:latest"

                        echo "Both Docker images pushed successfully!"
                    '''
                }
            }
        }


        // ==========================================
        // STAGE 11: DOCKER DEPLOYMENT
        // ==========================================

        stage('Docker Deployment') {
            steps {
                echo 'Deploying application using the deployment safety script...'

                withCredentials([
                    string(
                        credentialsId: 'job-recruitment-jwt-secret',
                        variable: 'JWT_SECRET'
                    ),
                    string(
                        credentialsId: 'job-recruitment-mongodb-uri',
                        variable: 'MONGODB_URI'
                    )
                ]) {
                    sh '''
                        set -eu
                        set +x

                        echo "=================================="
                        echo "EXECUTING STAGE 10 DEPLOYMENT SCRIPT"
                        echo "=================================="

                        test -f stage10-shell-check.sh
                        chmod 700 stage10-shell-check.sh
                        ./stage10-shell-check.sh
                    '''
                }
            }
        }

        // ==========================================
        // STAGE 12: DEPLOYMENT HEALTH CHECK
        // ==========================================

        stage('Deployment Health Check') {
            steps {
                echo 'Verifying deployed application...'

                sh '''
                    set -eu

                    echo "Checking Backend..."

                    curl -fsS http://localhost:5000/api/test

                    echo ""

                    echo "Checking Frontend..."

                    curl -fsSI http://localhost:8081

                    echo ""

                    echo "Checking Frontend API Proxy..."

                    curl -fsS http://localhost:8081/api/test

                    echo ""

                    echo "All deployment health checks passed!"
                '''
            }
        }

    }


    // ==========================================
    // POST BUILD ACTIONS
    // ==========================================

    post {

        success {
            echo '======================================'
            echo 'CI/CD PIPELINE SUCCESSFUL!'
            echo '======================================'

            echo 'Frontend and Backend tests passed.'
            echo 'Docker images built successfully.'
            echo 'Application deployed successfully.'
        }

        failure {
            echo '======================================'
            echo 'CI/CD PIPELINE FAILED!'
            echo '======================================'

            echo 'Check the failed stage logs.'
        }

        always {
            echo 'CI/CD Pipeline execution finished.'
        }
    }
}
