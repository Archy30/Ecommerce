import { randomInt } from "node:crypto";

type PaymentStatus = "success" | "failed" | "pending";

interface MockPaymentResult {
  status: PaymentStatus;
  gatewayPaymentId: string;
}

export const mockPaymentGateway = async (): Promise<MockPaymentResult> => {
  // Simulate gateway processing delay
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // For now, simulate successful payment
  return {
    status: "success",
    gatewayPaymentId: `MOCK_${randomInt(1000000)}_${Date.now()}`,
  };
};