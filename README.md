
# ☁️ SkyNest – Microservices-Based Cloud Storage Application

SkyNest is a cloud storage application built using a microservices architecture. It allows users to manage and store files through a distributed backend system.

The application separates file management, storage operations, and service discovery into independent services, making the system modular, scalable, and easier to maintain.

## 🚀 Features

- File upload and storage management.
- File retrieval and download.
- Separate Drive and Storage services.
- Service registration and discovery.
- Independent microservices architecture.
- React-based frontend.
- REST API communication between services.

## 🏗️ System Architecture

The project consists of four main components:

| Component | Responsibility |
|---|---|
| Drive Service | Handles file-related operations and business logic. |
| Storage Service | Manages actual file storage and retrieval. |
| Service Registry | Registers services and helps them discover each other. |
| SkyNest Frontend | Provides the user interface for interacting with the application. |

### Architecture Flow

```text
                 USER
                   |
                   v
          SKY NEST FRONTEND
                   |
                   v
             DRIVE SERVICE
                   |
                   v
            STORAGE SERVICE
                   |
                   v
             FILE STORAGE

          SERVICE REGISTRY
          (Service Discovery)
                   |
          +--------+--------+
          |                 |
          v                 v
     DRIVE SERVICE    STORAGE SERVICE
       Registration     Registration
```

## 🛠️ Technologies Used

### Backend
- Java
- Spring Boot
- Spring Web / REST APIs
- Spring Cloud (if configured)
- Microservices Architecture

### Frontend
- React.js
- JavaScript
- CSS

### Tools
- Maven / Gradle (depending on the individual service)
- Git & GitHub
- Postman
- IntelliJ IDEA / VS Code

## 📁 Project Structure

```text
SkyNest/
│
├── Drive-Service/
│   └── src/
│
├── Storage-Service/
│   └── src/
│
├── Service-Registory/
│   └── src/
│
├── SkyNest-frontend/
│   ├── src/
│   ├── public/
│   └── package.json
│
└── README.md
```

## ⚙️ Prerequisites

Make sure the following tools are installed:

- Java JDK (version required by your backend services)
- Node.js and npm
- Maven or Gradle (depending on your project configuration)
- Git
- IDE such as IntelliJ IDEA or VS Code

## 💻 Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/itsnazarealam/SkyNest.git
cd SkyNest
```

### 2. Configure and Run Service Registry

Navigate to the Service Registry directory:

```bash
cd Service-Registory
```

Run the application using Maven:

```bash
mvn spring-boot:run
```

Or run the main Spring Boot application class from your IDE.

### 3. Run Storage Service

Open another terminal:

```bash
cd Storage-Service
mvn spring-boot:run
```

### 4. Run Drive Service

Open another terminal:

```bash
cd Drive-Service
mvn spring-boot:run
```

### 5. Run Frontend

Open another terminal:

```bash
cd SkyNest-frontend
npm install
npm run dev
```

Open the local URL displayed in your terminal to access the frontend.

> **Note:** Start the Service Registry first, followed by Storage Service and Drive Service. Start the frontend after the backend services are running.

## 🔄 Application Workflow

1. The user interacts with the SkyNest frontend.
2. The frontend sends HTTP requests to the Drive Service.
3. The Drive Service processes the request and communicates with the Storage Service when file operations are required.
4. The Storage Service handles the actual file storage and retrieval.
5. The Service Registry helps services register and discover one another.
6. The response is returned to the frontend and displayed to the user.

## 🔧 Configuration

Before running the project, verify the following:

- Backend service ports in each `application.properties` or `application.yml`.
- Service Registry URL configured in the microservices.
- Frontend API base URL.
- Any required storage directories or environment variables.

Do not commit passwords, API keys, or other sensitive configuration values to GitHub.

## 🧪 API Testing

You can use Postman to test the backend REST APIs.

Make sure all required services are running before testing endpoints.

## 🔮 Future Improvements

- JWT-based authentication and authorization.
- User-specific file management.
- File sharing functionality.
- Cloud storage integration.
- Docker-based deployment.
- Improved monitoring and centralized logging.

## 👨‍💻 Author

**Md Nazare Alam**

- GitHub: [@itsnazarealam](https://github.com/itsnazarealam)
- LinkedIn: [LinkedIn Profile](https://www.linkedin.com/)

---
