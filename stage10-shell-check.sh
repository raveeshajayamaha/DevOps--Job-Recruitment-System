#!/bin/sh

                set -eu
                set +x

                NETWORK="job-recruitment-network"

                BACKEND_IMAGE="job-recruitment-backend:build-${BUILD_NUMBER}"
                FRONTEND_IMAGE="job-recruitment-frontend:build-${BUILD_NUMBER}"

                BACKEND_OLD="job-recruitment-backend-previous-${BUILD_NUMBER}"
                FRONTEND_OLD="job-recruitment-frontend-previous-${BUILD_NUMBER}"

               DEPLOYMENT_STARTED=0
               DEPLOYMENT_COMMITTED=0
               ROLLBACK_IN_PROGRESS=0


                # ==================================
                # HEALTH CHECK FUNCTION
                # ==================================

                wait_for_url() {
                    URL="$1"
                    DESCRIPTION="$2"

                    echo "Checking ${DESCRIPTION}..."

                  attempt=1

while [ "$attempt" -le 30 ]; do

    if curl -fsS "$URL" >/dev/null 2>&1; then
        echo "${DESCRIPTION}: HEALTHY"
        return 0
    fi

    sleep 2
    attempt=$((attempt + 1))
done

                    echo "${DESCRIPTION}: FAILED"
                    return 1
                }

                # ==================================
                # CHECK NETWORK CONNECTION
                # ==================================

                is_network_connected() {

                    CONTAINER="$1"

                    docker inspect "$CONTAINER" \
                        --format '{{if index .NetworkSettings.Networks "'"${NETWORK}"'"}}CONNECTED{{end}}' \
                        | grep -q '^CONNECTED$'
                }

                has_network_alias() {

                    CONTAINER="$1"
                    ALIAS="$2"

                    docker inspect "$CONTAINER" \
                        --format '{{range $name, $network := .NetworkSettings.Networks}}{{if eq $name "'"${NETWORK}"'"}}{{range $network.Aliases}}{{if eq . "'"${ALIAS}"'"}}CONNECTED{{end}}{{end}}{{end}}{{end}}' \
                        | grep -q '^CONNECTED$'
                }

                # ==================================
                # RESTORE PREVIOUS CONTAINER
                # ==================================

                restore_container() {

                    BACKUP="$1"
                    ORIGINAL="$2"
                    ALIAS="$3"
                    HEALTH_URL="$4"
                    DESCRIPTION="$5"

                    echo "Restoring ${DESCRIPTION}..."

                    if docker container inspect "$BACKUP" \
                        >/dev/null 2>&1; then

                        echo "Previous container found: ${BACKUP}"

                        if docker container inspect "$ORIGINAL" \
                            >/dev/null 2>&1; then

                            if ! docker rm -f "$ORIGINAL" \
                                >/dev/null 2>&1; then
                                echo "ERROR: Could not remove failed container: ${ORIGINAL}"
                                return 1
                            fi
                        fi

                        if ! docker rename "$BACKUP" "$ORIGINAL"; then
                            echo "ERROR: Could not restore backup container: ${BACKUP}"
                            return 1
                        fi
                    fi

                    if ! docker container inspect "$ORIGINAL" \
                        >/dev/null 2>&1; then

                        echo "Previous ${DESCRIPTION} container not found."
                        return 1
                    fi

                    if ! is_network_connected "$ORIGINAL"; then

                        docker network connect \
                            --alias "$ALIAS" \
                            "$NETWORK" \
                            "$ORIGINAL" || return 1

                    elif ! has_network_alias "$ORIGINAL" "$ALIAS"; then

                        echo "ERROR: ${ORIGINAL} is connected but required alias ${ALIAS} is missing."
                        return 1
                    fi

                    RUNNING=$(docker inspect "$ORIGINAL" \
                        --format '{{.State.Running}}')

                    if [ "$RUNNING" != "true" ]; then

                        docker start "$ORIGINAL" || return 1
                    fi

                    wait_for_url "$HEALTH_URL" \
                        "Restored ${DESCRIPTION}" || return 1

                    echo "${DESCRIPTION} restoration successful."

                    return 0
                }

                # ==================================
                # ROLLBACK FUNCTION
                # ==================================

                rollback() {

                    echo ""
                    echo "=================================="
                    echo "DEPLOYMENT FAILED - ROLLBACK"
                    echo "=================================="

                    ROLLBACK_FAILED=0

                    restore_container \
                        "$BACKEND_OLD" \
                        "job-recruitment-backend" \
                        "backend" \
                        "http://localhost:5000/api/test" \
                        "Backend" || ROLLBACK_FAILED=1

                    restore_container \
                        "$FRONTEND_OLD" \
                        "job-recruitment-frontend-v2" \
                        "frontend" \
                        "http://localhost:8081/api/test" \
                        "Frontend" || ROLLBACK_FAILED=1

                    echo ""

                    if [ "$ROLLBACK_FAILED" -eq 0 ]; then

                        echo "=================================="
                        echo "ROLLBACK SUCCESSFUL"
                        echo "Previous application restored."
                        echo "=================================="

                        return 0

                    else

                        echo "=================================="
                        echo "ROLLBACK FAILED"
                        echo "Manual investigation required."
                        echo "=================================="

                        return 1
                    fi
                }

                # ==================================
                # AUTOMATIC FAILURE HANDLER
                # ==================================

                on_exit() {

                    EXIT_CODE="$1"

                    if [ "$EXIT_CODE" -ne 0 ] &&
                    [ "$DEPLOYMENT_STARTED" -eq 1 ] &&
                    [ "$DEPLOYMENT_COMMITTED" -eq 0 ] &&
                    [ "$ROLLBACK_IN_PROGRESS" -eq 0 ]; then

                        ROLLBACK_IN_PROGRESS=1

                        trap - EXIT INT TERM

                        if ! rollback; then
                            echo "CRITICAL: Automatic rollback failed."
                            exit 1
                        fi

                        echo "Previous deployment restored."
                        exit "$EXIT_CODE"
                    fi
                }

                trap 'on_exit $?' EXIT
                trap 'exit 130' INT
                trap 'exit 143' TERM

                # ==================================
                # ==================================
                # CREDENTIAL VALIDATION
                # ==================================

                echo "Validating Jenkins credentials..."

                docker run --rm \
                    -e MONGODB_URI \
                    -e JWT_SECRET \
                    node:22-bookworm \
                    node -e '
                        try {
                            const u = new URL(process.env.MONGODB_URI);

                            const mongoValid =
                                ["mongodb:", "mongodb+srv:"].includes(u.protocol) &&
                                u.hostname === "mongodb" &&
                                u.pathname === "/job_recruitment_system";

                            const jwtSecret = process.env.JWT_SECRET || "";
                            const jwtValid =
                                Buffer.byteLength(jwtSecret, "utf8") >= 32;

                            console.log("MongoDB credential validation:", mongoValid);
                            console.log("JWT Secret validation:", jwtValid);

                            if (!mongoValid || !jwtValid) {
                                console.log("Credential validation: FAILED");
                                process.exit(1);
                            }

                            console.log("Credential validation: PASSED");

                        } catch (error) {
                            console.log("Credential validation: FAILED");
                            process.exit(1);
                        }
                    '

                echo "Jenkins credentials validated."

                # PRE-DEPLOYMENT CHECKS
                # ==================================

                echo "Checking new Docker images..."

                if ! docker image inspect "$BACKEND_IMAGE" >/dev/null 2>&1; then
                    echo "ERROR: Backend image not found: $BACKEND_IMAGE"
                    exit 1
                fi

                if ! docker image inspect "$FRONTEND_IMAGE" >/dev/null 2>&1; then
                    echo "ERROR: Frontend image not found: $FRONTEND_IMAGE"
                    exit 1
                fi

                echo "Both deployment images are available."

                echo "Checking MongoDB..."

                docker exec mongodb \
                    mongosh --quiet \
                    --eval 'db.adminCommand("ping").ok' \
                    | grep -q 1

                echo "MongoDB is healthy."

                echo "Checking Docker network..."

                docker network inspect "$NETWORK" >/dev/null

                echo "Checking Backend container..."

                if [ "$(docker inspect job-recruitment-backend --format '{{.State.Running}}')" != "true" ]; then
                    echo "ERROR: Backend container is not running."
                    exit 1
                fi

                if ! is_network_connected "job-recruitment-backend" ||
                    ! has_network_alias "job-recruitment-backend" "backend"; then
                    echo "ERROR: Backend network connection or alias is invalid."
                    exit 1
                fi

                echo "Backend is running and connected."

                echo "Checking Frontend container..."

                if [ "$(docker inspect job-recruitment-frontend-v2 --format '{{.State.Running}}')" != "true" ]; then
                    echo "ERROR: Frontend container is not running."
                    exit 1
                fi

                if ! is_network_connected "job-recruitment-frontend-v2" ||
                    ! has_network_alias "job-recruitment-frontend-v2" "frontend"; then
                    echo "ERROR: Frontend network connection or alias is invalid."
                    exit 1
                fi

                echo "Frontend is running and connected."

                if docker container inspect "$BACKEND_OLD" >/dev/null 2>&1; then
                    echo "Backend backup name already exists."
                    exit 1
                fi

                if docker container inspect "$FRONTEND_OLD" >/dev/null 2>&1; then
                    echo "Frontend backup name already exists."
                    exit 1
                fi

                echo "Pre-deployment checks passed."

                # ==================================
                # BACKUP OLD BACKEND
                # ==================================

                echo "Backing up existing Backend..."

                DEPLOYMENT_STARTED=1

                docker stop job-recruitment-backend

                docker network disconnect \
                    "$NETWORK" \
                    job-recruitment-backend

                docker rename \
                    job-recruitment-backend \
                    "$BACKEND_OLD"

                # ==================================
                # DEPLOY NEW BACKEND
                # ==================================

                echo "Starting new Backend..."

                docker run -d \
                    --name job-recruitment-backend \
                    --network "$NETWORK" \
                    --network-alias backend \
                    --restart unless-stopped \
                    -p 5000:5000 \
                    -e PORT=5000 \
                    -e MONGODB_URI \
                    -e JWT_SECRET \
                    -e FRONTEND_URL="http://localhost:8081" \
                    "$BACKEND_IMAGE"

                wait_for_url \
                    "http://localhost:5000/api/test" \
                    "New Backend"

                # ==================================
                # BACKUP OLD FRONTEND
                # ==================================

                echo "Backing up existing Frontend..."

                docker stop job-recruitment-frontend-v2

                docker network disconnect \
                    "$NETWORK" \
                    job-recruitment-frontend-v2

                docker rename \
                    job-recruitment-frontend-v2 \
                    "$FRONTEND_OLD"

                # ==================================
                # DEPLOY NEW FRONTEND
                # ==================================

                echo "Starting new Frontend..."

                docker run -d \
                    --name job-recruitment-frontend-v2 \
                    --network "$NETWORK" \
                    --network-alias frontend \
                    --restart unless-stopped \
                    -p 8081:80 \
                    "$FRONTEND_IMAGE"

                wait_for_url \
                    "http://localhost:8081/api/test" \
                    "New Frontend API Proxy"

                # ==================================
                # DEPLOYMENT SUCCESS
                # ==================================

                DEPLOYMENT_COMMITTED=1

                echo ""
                echo "=================================="
                echo "DEPLOYMENT SUCCESSFUL"
                echo "=================================="

                echo "Backend: HEALTHY"
                echo "Frontend: HEALTHY"
                echo "MongoDB: PRESERVED"

                echo "Previous Backend: $BACKEND_OLD"
                echo "Previous Frontend: $FRONTEND_OLD"

                echo "Rollback protection completed."
