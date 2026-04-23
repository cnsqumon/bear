use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Deserialize)]
pub struct AllocateParams {
    #[serde(rename = "targetAmount")]
    pub target_amount: f64,
    pub invoices: Vec<InvoiceInput>,
    #[serde(rename = "currentYm", default)]
    pub current_ym: Option<String>,
}

#[derive(Debug, Deserialize, Clone)]
pub struct InvoiceInput {
    pub id: String,
    #[serde(rename = "invoiceAmount")]
    pub invoice_amount: f64,
    #[serde(rename = "invoiceContent", default)]
    pub invoice_content: String,
    #[serde(rename = "invoiceDate", default)]
    pub invoice_date: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AllocateResult {
    pub allocations: Vec<Allocation>,
    #[serde(rename = "totalInvoiceAmount")]
    pub total_invoice_amount: f64,
    #[serde(rename = "totalReimbursement")]
    pub total_reimbursement: f64,
}

#[derive(Debug, Serialize)]
pub struct Allocation {
    #[serde(rename = "invoiceId")]
    pub invoice_id: String,
    #[serde(rename = "invoiceAmount")]
    pub invoice_amount: f64,
    #[serde(rename = "reimbursementAmount")]
    pub reimbursement_amount: f64,
}

fn round2(num: f64) -> f64 {
    (num * 100.0).round() / 100.0
}

struct InvoiceCents {
    id: String,
    amount_cents: i64,
    original_amount: f64,
}

pub fn allocate(params: AllocateParams) -> Result<AllocateResult, String> {
    let target_amount = params.target_amount;
    let invoices = params.invoices;
    let _current_ym = params.current_ym; // 暂时未使用，后续 Task 10-12 会接入
    if target_amount < 0.0 {
        return Err("目标实报金额不能为负数".into());
    }

    if invoices.is_empty() {
        return Err("发票列表不能为空".into());
    }

    for inv in &invoices {
        if inv.invoice_amount <= 0.0 {
            return Err("所有发票的金额必须已填写且为正数".into());
        }
    }

    let total_invoice_amount: f64 = invoices.iter().map(|inv| inv.invoice_amount).sum();

    if target_amount > total_invoice_amount + 0.001 {
        return Err("目标实报金额不能超过合计发票金额".into());
    }

    // Special case: target is 0
    if target_amount == 0.0 {
        let allocations = invoices
            .iter()
            .map(|inv| Allocation {
                invoice_id: inv.id.clone(),
                invoice_amount: inv.invoice_amount,
                reimbursement_amount: 0.0,
            })
            .collect();
        return Ok(AllocateResult {
            allocations,
            total_invoice_amount: round2(total_invoice_amount),
            total_reimbursement: 0.0,
        });
    }

    // Convert to cents to avoid floating point issues
    let target_cents = (target_amount * 100.0).round() as i64;
    let invoice_cents: Vec<InvoiceCents> = invoices
        .iter()
        .map(|inv| InvoiceCents {
            id: inv.id.clone(),
            amount_cents: (inv.invoice_amount * 100.0).round() as i64,
            original_amount: inv.invoice_amount,
        })
        .collect();

    // Try greedy allocation first
    if let Some(allocation) = greedy_allocate(target_cents, &invoice_cents) {
        return Ok(build_result(
            &allocation,
            &invoice_cents,
            total_invoice_amount,
            target_amount,
        ));
    }

    // Greedy failed, use DP
    let allocation = dp_allocate(target_cents, &invoice_cents);
    Ok(build_result(
        &allocation,
        &invoice_cents,
        total_invoice_amount,
        target_amount,
    ))
}

fn greedy_allocate(
    target_cents: i64,
    invoice_cents: &[InvoiceCents],
) -> Option<HashMap<String, i64>> {
    let mut sorted_indices: Vec<usize> = (0..invoice_cents.len()).collect();
    sorted_indices.sort_by(|&a, &b| {
        invoice_cents[b]
            .amount_cents
            .cmp(&invoice_cents[a].amount_cents)
    });

    let mut allocation: HashMap<String, i64> = HashMap::new();
    let mut remaining = target_cents;

    // Try exact match: select invoices with amount <= remaining
    for &idx in &sorted_indices {
        if remaining <= 0 {
            break;
        }
        let inv = &invoice_cents[idx];
        if inv.amount_cents <= remaining {
            allocation.insert(inv.id.clone(), inv.amount_cents);
            remaining -= inv.amount_cents;
        }
    }

    if remaining == 0 {
        // Perfect match
        for inv in invoice_cents {
            allocation.entry(inv.id.clone()).or_insert(0);
        }
        return Some(allocation);
    }

    // Still remaining, find an unselected invoice for partial use
    for &idx in &sorted_indices {
        let inv = &invoice_cents[idx];
        if !allocation.contains_key(&inv.id) && inv.amount_cents >= remaining {
            allocation.insert(inv.id.clone(), remaining);
            remaining = 0;
            break;
        }
    }

    if remaining == 0 {
        for inv in invoice_cents {
            allocation.entry(inv.id.clone()).or_insert(0);
        }
        return Some(allocation);
    }

    // Greedy cannot satisfy
    None
}

fn dp_allocate(target_cents: i64, invoice_cents: &[InvoiceCents]) -> HashMap<String, i64> {
    // Convert to yuan-level integers to control DP table size
    let target_yuan = (target_cents / 100) as usize;
    let n = invoice_cents.len();
    let amounts: Vec<usize> = invoice_cents
        .iter()
        .map(|inv| (inv.amount_cents / 100) as usize)
        .collect();

    // DP: dp[j] = max amount achievable with capacity j
    let mut dp = vec![0usize; target_yuan + 1];
    let mut selected = vec![vec![false; target_yuan + 1]; n];

    for i in 0..n {
        for j in (amounts[i]..=target_yuan).rev() {
            if dp[j - amounts[i]] + amounts[i] > dp[j] {
                dp[j] = dp[j - amounts[i]] + amounts[i];
                selected[i][j] = true;
            }
        }
    }

    // Backtrack to find chosen invoices
    let mut chosen_ids: HashSet<String> = HashSet::new();
    let mut j = target_yuan;
    for i in (0..n).rev() {
        if selected[i][j] {
            chosen_ids.insert(invoice_cents[i].id.clone());
            j -= amounts[i];
        }
    }

    // Calculate exact chosen total in cents
    let chosen_total: i64 = invoice_cents
        .iter()
        .filter(|inv| chosen_ids.contains(&inv.id))
        .map(|inv| inv.amount_cents)
        .sum();

    let mut allocation: HashMap<String, i64> = HashMap::new();

    if chosen_total >= target_cents {
        // Chosen subset >= target, need partial use of one invoice
        let mut assigned: i64 = 0;
        let mut chosen_arr: Vec<&InvoiceCents> = invoice_cents
            .iter()
            .filter(|inv| chosen_ids.contains(&inv.id))
            .collect();
        chosen_arr.sort_by_key(|inv| inv.amount_cents);

        for inv in chosen_arr {
            let needed = target_cents - assigned;
            if needed <= 0 {
                allocation.insert(inv.id.clone(), 0);
            } else if inv.amount_cents <= needed {
                allocation.insert(inv.id.clone(), inv.amount_cents);
                assigned += inv.amount_cents;
            } else {
                allocation.insert(inv.id.clone(), needed);
                assigned += needed;
            }
        }
    } else {
        // Chosen subset < target, use all chosen fully, find one more for partial
        for inv in invoice_cents {
            if chosen_ids.contains(&inv.id) {
                allocation.insert(inv.id.clone(), inv.amount_cents);
            }
        }

        let gap = target_cents - chosen_total;
        let mut candidates: Vec<&InvoiceCents> = invoice_cents
            .iter()
            .filter(|inv| !chosen_ids.contains(&inv.id) && inv.amount_cents >= gap)
            .collect();
        candidates.sort_by_key(|inv| inv.amount_cents);

        if let Some(candidate) = candidates.first() {
            allocation.insert(candidate.id.clone(), gap);
        } else {
            // No single invoice can fill the gap, use the largest unselected
            let mut remaining: Vec<&InvoiceCents> = invoice_cents
                .iter()
                .filter(|inv| !chosen_ids.contains(&inv.id))
                .collect();
            remaining.sort_by(|a, b| b.amount_cents.cmp(&a.amount_cents));

            if let Some(inv) = remaining.first() {
                allocation.insert(inv.id.clone(), gap.min(inv.amount_cents));
            }
        }
    }

    // Fill unallocated invoices with 0
    for inv in invoice_cents {
        allocation.entry(inv.id.clone()).or_insert(0);
    }

    allocation
}

fn build_result(
    allocation: &HashMap<String, i64>,
    invoice_cents: &[InvoiceCents],
    total_invoice_amount: f64,
    target_amount: f64,
) -> AllocateResult {
    let allocations = invoice_cents
        .iter()
        .map(|inv| {
            let reimb_cents = allocation.get(&inv.id).copied().unwrap_or(0);
            Allocation {
                invoice_id: inv.id.clone(),
                invoice_amount: inv.original_amount,
                reimbursement_amount: round2(reimb_cents as f64 / 100.0),
            }
        })
        .collect();

    AllocateResult {
        allocations,
        total_invoice_amount: round2(total_invoice_amount),
        total_reimbursement: round2(target_amount),
    }
}
