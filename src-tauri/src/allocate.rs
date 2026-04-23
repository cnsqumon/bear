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

/// 解析 "YYYY-MM-DD" 或 "YYYY-MM" 的前 7 位为 (year, month)
fn parse_ym(date: &str) -> Option<(i32, i32)> {
    let bytes = date.as_bytes();
    if bytes.len() < 7 || bytes[4] != b'-' {
        return None;
    }
    let y: i32 = std::str::from_utf8(&bytes[0..4]).ok()?.parse().ok()?;
    let m: i32 = std::str::from_utf8(&bytes[5..7]).ok()?.parse().ok()?;
    if !(1..=12).contains(&m) {
        return None;
    }
    Some((y, m))
}

/// 月差 = currentYm - invoiceYm（按自然月）
fn month_diff_ym(current: (i32, i32), invoice: (i32, i32)) -> i32 {
    (current.0 * 12 + current.1) - (invoice.0 * 12 + invoice.1)
}

/// 是否为高优先级（餐饮服务 + 月差 >= 3）
fn is_high_priority(inv: &InvoiceInput, current_ym: Option<(i32, i32)>) -> bool {
    if !inv.invoice_content.contains("餐饮服务") {
        return false;
    }
    let Some(curr) = current_ym else { return false; };
    let Some(date) = inv.invoice_date.as_deref() else { return false; };
    let Some(inv_ym) = parse_ym(date) else { return false; };
    month_diff_ym(curr, inv_ym) >= 3
}

/// 分精度 DP 上限：目标 ≤ 20,000 元（2,000,000 分）且发票数 ≤ 128
const BITMASK_DP_MAX_CENTS: i64 = 2_000_000;
const BITMASK_DP_MAX_INVOICES: usize = 128;

#[derive(Debug)]
struct BitmaskDpResult {
    chosen_ids: HashSet<String>,
    chosen_sum_cents: i64,
}

/// 1D 位掩码 DP：在 group 中求子集和最接近 target（不超过）的子集。
/// 返回 None 表示不适用（超出容量限制），调用者应回退元级 DP。
fn subset_sum_dp_bitmask(
    group: &[InvoiceCents],
    target_cents: i64,
) -> Option<BitmaskDpResult> {
    if target_cents < 0 {
        return None;
    }
    if group.len() > BITMASK_DP_MAX_INVOICES {
        return None;
    }
    if target_cents > BITMASK_DP_MAX_CENTS {
        return None;
    }

    let cap = target_cents as usize;
    let n = group.len();
    let mut dp: Vec<Option<u128>> = vec![None; cap + 1];
    dp[0] = Some(0u128);

    for (i, inv) in group.iter().enumerate() {
        if inv.amount_cents <= 0 {
            continue;
        }
        let w = inv.amount_cents as usize;
        if w > cap {
            continue;
        }
        for j in (w..=cap).rev() {
            if dp[j].is_none() {
                if let Some(prev) = dp[j - w] {
                    dp[j] = Some(prev | (1u128 << i));
                }
            }
        }
    }

    // 找最大的可达 j ≤ cap
    let mut best_j: usize = 0;
    for j in (0..=cap).rev() {
        if dp[j].is_some() {
            best_j = j;
            break;
        }
    }
    let mask = dp[best_j].unwrap_or(0u128);

    let mut chosen_ids = HashSet::new();
    for i in 0..n {
        if (mask >> i) & 1 == 1 {
            chosen_ids.insert(group[i].id.clone());
        }
    }

    Some(BitmaskDpResult {
        chosen_ids,
        chosen_sum_cents: best_j as i64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_ym_valid_full_date() {
        assert_eq!(parse_ym("2026-04-02"), Some((2026, 4)));
    }

    #[test]
    fn test_parse_ym_valid_ym_only() {
        assert_eq!(parse_ym("2026-04"), Some((2026, 4)));
    }

    #[test]
    fn test_parse_ym_invalid_format() {
        assert_eq!(parse_ym("2026/04/02"), None);
        assert_eq!(parse_ym("26-04-02"), None);
        assert_eq!(parse_ym(""), None);
        assert_eq!(parse_ym("abcd-ef"), None);
    }

    #[test]
    fn test_parse_ym_invalid_month() {
        assert_eq!(parse_ym("2026-13-01"), None);
        assert_eq!(parse_ym("2026-00-01"), None);
    }

    #[test]
    fn test_month_diff_ym() {
        assert_eq!(month_diff_ym((2026, 4), (2026, 1)), 3);
        assert_eq!(month_diff_ym((2026, 4), (2025, 12)), 4);
        assert_eq!(month_diff_ym((2026, 4), (2026, 4)), 0);
    }

    fn make_inv(id: &str, amt: f64, content: &str, date: Option<&str>) -> InvoiceInput {
        InvoiceInput {
            id: id.into(),
            invoice_amount: amt,
            invoice_content: content.into(),
            invoice_date: date.map(|s| s.to_string()),
        }
    }

    #[test]
    fn test_is_high_priority_restaurant_expired() {
        let inv = make_inv("a", 100.0, "餐饮服务", Some("2025-12-15"));
        assert!(is_high_priority(&inv, Some((2026, 4)))); // 月差 4
    }

    #[test]
    fn test_is_high_priority_restaurant_expiring_exactly_3() {
        let inv = make_inv("a", 100.0, "餐饮服务、茶水", Some("2026-01-05"));
        assert!(is_high_priority(&inv, Some((2026, 4)))); // 月差 3
    }

    #[test]
    fn test_is_high_priority_restaurant_fresh() {
        let inv = make_inv("a", 100.0, "餐饮服务", Some("2026-02-15"));
        assert!(!is_high_priority(&inv, Some((2026, 4)))); // 月差 2
    }

    #[test]
    fn test_is_high_priority_non_restaurant() {
        let inv = make_inv("a", 100.0, "技术服务费", Some("2025-01-01"));
        assert!(!is_high_priority(&inv, Some((2026, 4))));
    }

    #[test]
    fn test_is_high_priority_missing_date() {
        let inv = make_inv("a", 100.0, "餐饮服务", None);
        assert!(!is_high_priority(&inv, Some((2026, 4))));
    }

    #[test]
    fn test_is_high_priority_missing_current_ym() {
        let inv = make_inv("a", 100.0, "餐饮服务", Some("2025-01-01"));
        assert!(!is_high_priority(&inv, None));
    }

    fn ic(id: &str, amt_cents: i64) -> InvoiceCents {
        InvoiceCents {
            id: id.into(),
            amount_cents: amt_cents,
            original_amount: amt_cents as f64 / 100.0,
        }
    }

    #[test]
    fn test_bitmask_dp_exact_match() {
        let group = vec![ic("a", 6000), ic("b", 4000)];
        let result = subset_sum_dp_bitmask(&group, 10000).unwrap();
        assert_eq!(result.chosen_sum_cents, 10000);
        assert_eq!(result.chosen_ids.len(), 2);
    }

    #[test]
    fn test_bitmask_dp_closest_below() {
        // target 150 元，发票 [60,40,40,40]，最佳 ≤ 150 为 60+40+40=140
        let group = vec![ic("a", 6000), ic("b", 4000), ic("c", 4000), ic("d", 4000)];
        let result = subset_sum_dp_bitmask(&group, 15000).unwrap();
        assert_eq!(result.chosen_sum_cents, 14000);
        assert_eq!(result.chosen_ids.len(), 3);
    }

    #[test]
    fn test_bitmask_dp_empty_group() {
        let group: Vec<InvoiceCents> = vec![];
        let result = subset_sum_dp_bitmask(&group, 10000).unwrap();
        assert_eq!(result.chosen_sum_cents, 0);
        assert!(result.chosen_ids.is_empty());
    }

    #[test]
    fn test_bitmask_dp_all_items_exceed_target() {
        let group = vec![ic("big", 50000)];
        let result = subset_sum_dp_bitmask(&group, 10000).unwrap();
        assert_eq!(result.chosen_sum_cents, 0);
        assert!(result.chosen_ids.is_empty());
    }

    #[test]
    fn test_bitmask_dp_rejects_oversized_target() {
        let group = vec![ic("a", 100)];
        assert!(subset_sum_dp_bitmask(&group, 3_000_000).is_none());
    }

    #[test]
    fn test_bitmask_dp_rejects_too_many_invoices() {
        let group: Vec<InvoiceCents> = (0..130)
            .map(|i| ic(&format!("i{}", i), 100))
            .collect();
        assert!(subset_sum_dp_bitmask(&group, 10000).is_none());
    }
}
