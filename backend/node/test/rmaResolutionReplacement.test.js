process.env.JWT_SECRET = "test-secret-for-rma-resolution";

const mockConnectionExecute = jest.fn();
const mockConnection = {
  execute: (...args) => mockConnectionExecute(...args),
  beginTransaction: jest.fn().mockResolvedValue(),
  commit: jest.fn().mockResolvedValue(),
  rollback: jest.fn().mockResolvedValue(),
  release: jest.fn(),
};
const mockGetConnection = jest.fn().mockResolvedValue(mockConnection);

jest.mock("../src/config/db", () => ({
  execute: jest.fn(),
  getConnection: (...args) => mockGetConnection(...args),
}));

const { resolveRma } = require("../src/services/rmaResolutionService");

describe("resolveRma replacement", () => {
  beforeEach(() => {
    mockConnectionExecute.mockReset();
  });

  test("creates a separate RMA-numbered replacement order with defect quantity", async () => {
    const calls = [];
    mockConnectionExecute.mockImplementation((query, params) => {
      calls.push({ query, params });
      if (query.includes("FROM rma_requests r JOIN orders o") && query.includes("FOR UPDATE")) {
        return Promise.resolve([[{
          id: 7,
          rma_number: "RMA-2026-006",
          order_id: 15,
          customer_id: 1,
          verification_status: "verified",
          resolution_type: null,
          claim_reason: "[defect_quantity: 8] retak",
          order_number: "ORD-2026-1207",
          total_order_value: "13000000.00",
        }], []]);
      }
      if (query.includes("SELECT unit_price FROM order_items")) {
        return Promise.resolve([[{ unit_price: "130000.00" }], []]);
      }
      if (query.includes("FROM order_items oi LEFT JOIN materials")) {
        return Promise.resolve([[{
          material_id: 6,
          drawer_type_code: "DRW-MRT-450",
          finished_length_mm: 450,
          finished_width_mm: 380,
          finished_height_mm: 140,
          default_length_mm: 2440,
          default_width_mm: 1220,
        }], []]);
      }
      if (query.includes("INSERT INTO orders")) {
        return Promise.resolve([{ insertId: 44 }, []]);
      }
      return Promise.resolve([{ affectedRows: 1, insertId: 1 }, []]);
    });

    const result = await resolveRma(7, { resolution_type: "replacement", material_source: "company_expense" });
    expect(result.resolution_type).toBe("replacement");

    const orderInsert = calls.find((c) => c.query.includes("INSERT INTO orders"));
    expect(orderInsert.params.slice(0, 3)).toEqual(["ORD-RMA-2026-006", 1, "RMA-2026-006"]);
    expect(orderInsert.query).toContain("'rma_replacement'");
    expect(orderInsert.params[4]).toBe(15);

    const itemInsert = calls.find((c) => c.query.includes("INSERT INTO order_items"));
    expect(itemInsert.params.slice(0, 3)).toEqual([44, 6, "DRW-MRT-450"]);
    expect(itemInsert.params[6]).toBe(8);

    const jobInsert = calls.find((c) => c.query.includes("INSERT INTO cutting_jobs"));
    expect(jobInsert.params[0]).toBe(44);
  });

  test("rejects an RMA that already has a resolution", async () => {
    mockConnectionExecute.mockImplementation((query) => {
      if (query.includes("FROM rma_requests r JOIN orders o")) {
        return Promise.resolve([[{
          id: 7,
          verification_status: "verified",
          resolution_type: "replacement",
        }], []]);
      }
      return Promise.resolve([[], []]);
    });

    await expect(
      resolveRma(7, { resolution_type: "replacement", material_source: "company_expense" }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});
