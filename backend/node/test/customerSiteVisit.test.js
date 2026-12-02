process.env.JWT_SECRET = "test-secret-for-customer-site-visit-tests";

const mockDbExecute = jest.fn();

jest.mock("../src/config/db", () => ({
  execute: mockDbExecute,
}));

const request = require("supertest");
const app = require("../src/app");
const { generateToken } = require("../src/middleware/auth");

const customerCookie = `auth_token=${generateToken({ userId: 9, role: "customer" })}`;

describe("Customer Site Visit API", () => {
  beforeEach(() => {
    mockDbExecute.mockReset();
    mockDbExecute.mockImplementation((query) => {
      if (query.includes("SELECT id, username, role FROM users WHERE id = ?")) {
        return Promise.resolve([[{ id: 9, username: "buyer1", role: "customer" }], []]);
      }
      if (query.includes("FROM customers")) {
        return Promise.resolve([[{ id: 10, company_name: "PT Jaya Mebel" }], []]);
      }
      if (query.includes("SELECT * FROM orders WHERE id = ? AND customer_id = ?")) {
        return Promise.resolve([[{ id: 7, order_number: "PO-2026-001", customer_id: 10 }], []]);
      }
      return Promise.resolve([{ insertId: 1 }, []]);
    });
  });

  test("schedules a factory site visit and logs it to po_tracking_logs", async () => {
    const response = await request(app)
      .post("/api/customer/orders/7/site-visit")
      .set("Cookie", customerCookie)
      .send({
        visit_date: "2026-12-05",
        visitor_name: "Budi Santoso",
        notes: "Cek fisik 200 pcs sebelum pelunasan",
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      order_id: 7,
      visit_date: "2026-12-05",
      visitor_name: "Budi Santoso",
    });
    expect(mockDbExecute).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO po_tracking_logs"),
      [7, expect.stringContaining("[Site Visit]"), 9],
    );
  });

  test("validates visit_date and visitor_name", async () => {
    const response = await request(app)
      .post("/api/customer/orders/7/site-visit")
      .set("Cookie", customerCookie)
      .send({ visit_date: "invalid", visitor_name: "" });

    expect(response.status).toBe(422);
    expect(response.body.success).toBe(false);
  });
});
