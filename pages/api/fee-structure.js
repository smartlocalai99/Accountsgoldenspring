import { query } from "@/lib/db";

const DEFAULT_ROWS = [
  ["Nursery", 9600],
  ["LKG", 10800],
  ["UKG", 10800],
  ["Class 1", 13200],
  ["Class 2", 13200],
  ["Class 3", 14400],
  ["Class 4", 14400],
  ["Class 5", 15600],
  ["Class 6", 15600],
  ["Class 7", 16800],
  ["Class 8", 16800],
  ["Class 9", 18000],
  ["Class 10", 24000],
];

async function ensureFeeStructureTable() {
  await query(
    `
      CREATE TABLE IF NOT EXISTS public.fee_structure (
        id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        class_name VARCHAR(50) UNIQUE NOT NULL,
        school_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
        hostel_first_term_fee NUMERIC(12, 2) NOT NULL DEFAULT 40000,
        hostel_second_term_fee NUMERIC(12, 2) NOT NULL DEFAULT 20000,
        display_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    []
  );

  for (const [index, [className, schoolFee]] of DEFAULT_ROWS.entries()) {
    await query(
      `
        INSERT INTO public.fee_structure (
          class_name,
          school_fee,
          hostel_first_term_fee,
          hostel_second_term_fee,
          display_order
        ) VALUES ($1, $2, 40000, 20000, $3)
        ON CONFLICT (class_name) DO NOTHING
      `,
      [className, schoolFee, index + 1]
    );
  }
}

function normalizeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
}

function mapRow(row) {
  return {
    id: row.id,
    class_name: row.class_name,
    school_fee: Number(row.school_fee || 0),
    hostel_first_term_fee: Number(row.hostel_first_term_fee || 0),
    hostel_second_term_fee: Number(row.hostel_second_term_fee || 0),
    hostel_total_fee:
      Number(row.hostel_first_term_fee || 0) +
      Number(row.hostel_second_term_fee || 0),
    display_order: Number(row.display_order || 0),
  };
}

export default async function handler(req, res) {
  try {
    await ensureFeeStructureTable();

    if (req.method === "GET") {
      const result = await query(
        `
          SELECT *
          FROM public.fee_structure
          ORDER BY display_order ASC, id ASC
        `,
        []
      );

      return res.status(200).json({
        success: true,
        rows: result.rows.map(mapRow),
      });
    }

    if (req.method === "PUT") {
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];

      for (const [index, row] of rows.entries()) {
        const className = String(row.class_name || "").trim();

        if (!className) {
          continue;
        }

        await query(
          `
            INSERT INTO public.fee_structure (
              class_name,
              school_fee,
              hostel_first_term_fee,
              hostel_second_term_fee,
              display_order
            ) VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (class_name)
            DO UPDATE SET
              school_fee = EXCLUDED.school_fee,
              hostel_first_term_fee = EXCLUDED.hostel_first_term_fee,
              hostel_second_term_fee = EXCLUDED.hostel_second_term_fee,
              display_order = EXCLUDED.display_order,
              updated_at = NOW()
          `,
          [
            className,
            normalizeNumber(row.school_fee),
            normalizeNumber(row.hostel_first_term_fee),
            normalizeNumber(row.hostel_second_term_fee),
            Number(row.display_order || index + 1),
          ]
        );
      }

      const result = await query(
        `
          SELECT *
          FROM public.fee_structure
          ORDER BY display_order ASC, id ASC
        `,
        []
      );

      return res.status(200).json({
        success: true,
        rows: result.rows.map(mapRow),
      });
    }

    res.setHeader("Allow", ["GET", "PUT"]);
    return res.status(405).json({ success: false, error: "Method not allowed" });
  } catch (error) {
    console.error("Fee structure API Error:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "Failed to save fee structure",
    });
  }
}
