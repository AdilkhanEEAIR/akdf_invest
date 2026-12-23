export const E2E = {
  backendPort: 8010,
  frontendPort: 3010,
  backendUrl: "http://127.0.0.1:8010",
  frontendUrl: "http://localhost:3010",
  staffPassword: "e2e-staff-password-1",
  analystEmail: "analyst.e2e@example.test",
  boardEmail: "board.e2e@example.test",
  secondBoardEmail: "board2.e2e@example.test",
  thirdBoardEmail: "board3.e2e@example.test",
  adminEmail: "admin.e2e@example.test",
  samples: "../backend/var/e2e/samples",
} as const;
