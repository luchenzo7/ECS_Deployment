# DevOps Code Challenge — ECS Deployment

This repository contains a Dockerized **Node.js backend** and **React frontend**, deployed on **AWS ECS Fargate** behind an **Application Load Balancer**, with **CI/CD** provided by **Jenkins** (running inside a Docker container on EC2) and **infrastructure provisioned via Terraform**.

The frontend communicates with the backend through the ALB and displays:

```
SUCCESS <guid>
```

## 📦 Project Architecture — Components Deployed

### **Application**

- **Frontend**: React application served via `serve`, running on port **3000**
- **Backend**: Express API running on port **8080**

### **AWS Infrastructure (Terraform)**

- VPC, Subnets, IGW, NAT Gateway
- ECS Cluster (Fargate)
- ECS Services & Task Definitions (frontend + backend)
- Application Load Balancer (ALB) + Target Groups + Listener Rules
- Security Groups
- IAM Roles (ECS Execution + Task roles)
- Auto-Scaling policies (CPU-based scaling on frontend service)

### **CI/CD Pipeline**

- Jenkins running as a **Docker container** on EC2
- Jenkins builds Docker images and pushes to **ECR**
- Jenkins deploys updated ECS task definitions automatically

---

## 🐳 Dockerfiles

These are the actual Dockerfiles used in this project.

### Backend Dockerfile (`backend/Dockerfile`)

    FROM node:16
    WORKDIR /app
    COPY package*.json ./
    RUN npm ci
    COPY . .
    EXPOSE 8080
    CMD ["npm", "start"]

### Frontend Dockerfile (`frontend/Dockerfile`)

    FROM node:18
    WORKDIR /app
    ENV NODE_OPTIONS=--openssl-legacy-provider
    COPY package*.json ./
    RUN npm install
    COPY . .
    RUN npm run build
    RUN npm install -g serve
    EXPOSE 3000
    CMD ["serve", "-s", "build"]

## ✅ Project Requirements Met

- Dockerized frontend & backend
- Automated AWS deployment via Terraform & ECS Fargate
- CI/CD from Jenkins → ECR → ECS
- Infrastructure as Code (Terraform)
- Autoscaling based on CPU (frontend service)
- Public ALB endpoint for frontend
- Clean, replicable instructions

---

## Prerequisites

To recreate this deployment you need:

- An AWS account with permissions for:
  - VPC, EC2, ECS, ECR, IAM, ALB, CloudWatch, Auto Scaling
- A workstation with:
  - Git
  - Terraform >= 1.5
  - AWS CLI v2 configured with an IAM user/role that can create the resources above
- Docker installed locally **or** on a build server (Jenkins EC2 in this project)

> Note: In this solution, CI/CD is handled by **Jenkins running in a Docker container on an EC2 instance**.

---

## Local Development

You can still run the app locally without Docker to verify changes.

### Backend

```bash
cd backend
npm ci
npm start
```

Backend listens on http://localhost:8080 and returns JSON:

```
{ "id": "<guid>" }
```

### Frontend

Update frontend/src/config.js to point to your backend (for local dev):

```js
const config = {
  backendUrl: "http://localhost:8080/api",
};
export default config;
```

Then:

```bash
cd frontend
npm install
npm start
```

Open http://localhost:3000 and you should see:

```text
SUCCESS <guid>
```

> Note: If you’re using Node 20+, set
> export NODE_OPTIONS=--openssl-legacy-provider (or PowerShell equivalent) before npm start, or use Node 18 with nvm.

## Infrastructure Deployment with Terraform

All infrastructure is defined under the terraform/ directory.

It creates:

- VPC, subnets, route tables, NAT
- ECS cluster (Fargate)
- ECR repositories (frontend + backend)
- ECS task definitions & services
- Application Load Balancer + target groups + listeners
- IAM roles for ECS & tasks
- Auto-scaling policy on the frontend service CPU

### Init & apply

From the repo root:

```bash
cd terraform
terraform init
terraform plan
terraform apply
```

## Jenkins on EC2 (Docker-in-Docker)

CI/CD is handled by a Jenkins container running on an Amazon Linux EC2 instance.

1. SSH into the instance as ec2-user
2. Install & enable Docker on the host

```bash
# Install Docker
sudo dnf install docker -y

# Start & enable Docker
sudo systemctl start docker
sudo systemctl enable docker

# Optional: verify
docker version
```

3. Prepare Jenkins home directory

```bash
sudo mkdir -p /var/jenkins_home
sudo chown 1000:1000 /var/jenkins_home
sudo chmod 775 /var/jenkins_home
```

4. Find Docker group id (GID)

```bash
getent group docker
# Example output: docker:x:993:ec2-user
```

Note the GID (for example 993) — used in the next step.

5. Run Jenkins container

```bash
docker run -d \
  --name jenkins \
  -p 8080:8080 \
  -v /var/jenkins_home:/var/jenkins_home \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --group-add 993 \
  jenkins/jenkins:lts
```

Replace 993 with the actual Docker group id from your system.

```
Open http://<EC2-public-ip>:8080 and complete the Jenkins setup wizard
```

## Install Docker CLI & AWS CLI inside the Jenkins container

Jenkins needs Docker and AWS CLI inside the container so pipelines can:

- Build images
- Push to ECR

Shell into the container as root:

```bash
docker exec -u root -it jenkins bash
```

Inside the container:

```bash
apt-get update
apt-get install -y docker.io curl unzip

# Install AWS CLI v2
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
./aws/install

# Quick checks
docker --version
aws --version
exit
```

Back on the host:

```bash
docker restart jenkins
```

## Jenkins Configuration

In the Jenkins UI:

1. Install plugins

- Docker
- Amazon EC2
- Amazon ECS

2. Add credentials

- AWS Credentials (access key / secret key)
- Github PAT

3. Create a pipeline job

   Example name: ECS_Deployment_Pipeline

   - The Jenkins job is configured as:
     - Type: **Pipeline**
     - Definition: **Pipeline script from SCM**
     - SCM: **Git** → pointing to GitHub repository
   - Build triggering:
     - Builds can be triggered manually via **“Build Now”**.
     - Builds can be triggered via webhook.
       - Configure a GitHub webhook to: `http://<jenkins-url>/github-webhook/`
     - Enable **“GitHub hook trigger for GITScm polling”** in the job.

4. Pipeline tasks (conceptual)

   The job performs the following high-level steps:

- Checkout this GitHub repo (main branch).
- Build Docker images using the Dockerfiles:
  - backend/Dockerfile
  - frontend/Dockerfile
- Tag images with the ECR repo URLs & latest (or a build number).
- Log in to ECR using aws ecr get-login-password and push images.
- After a successful run, ECS services are refreshed with the new task definitions pointing at the newly pushed images.

## Frontend Configuration for Backend URL

The React app uses frontend/src/config.js to know where to call the API.

Example:

```js
const config = {
  backendUrl: "http://<ALB-DNS>/api",
};

export default config;
```

For this deployment, the value is set to the internal service URL exposed through the Application Load Balancer created by Terraform.

Any time you destroy/recreate the ALB, update this value with the new DNS name and commit/push so Jenkins can redeploy.

## Load Testing & Auto-Scaling

To demonstrate ECS auto-scaling, a simple load test was run from the Jenkins EC2 host using siege.

Install siege (on Amazon Linux):

```bash
sudo dnf install siege -y
```

Run load against the frontend ALB URL:

```bash
siege -c 250 -t 2M http://<frontend-alb-dns>
```

While siege is running, watch the ECS service:

- ECS console → Cluster → devops-challenge-cluster
- Service: devops-challenge-frontend-service
- Tabs:
  - Service auto scaling
  - Events

You should see tasks scale up (and later back down) based on the ECSServicesAverageCPUUtilization target configured in Terraform.

## Destroying the Environment

To clean up all AWS resources created by Terraform:

```bash
cd terraform
terraform destroy
```

Confirm the plan, and Terraform will delete:

- ECS services & cluster
- Tasks & IAM roles
- ALB, listeners, target groups
- ECR repos (if not in use)
- VPC, subnets, routes, NAT gateway (depending on config)
