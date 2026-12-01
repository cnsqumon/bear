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
    #[serde(rename = "invoiceCategory", default)]
    pub invoice_category: Option<String>,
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

#[derive(Clone)]
struct InvoiceCents {
    id: String,
    amount_cents: i64,
    original_amount: f64,
}

pub fn allocate(params: AllocateParams) -> Result<AllocateResult, String> {
    let target_amount = params.target_amount;
    let invoices = params.invoices;
    let current_ym: Option<(i32, i32)> = params
        .current_ym
        .as_deref()
        .and_then(parse_ym);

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

    let target_cents = (target_amount * 100.0).round() as i64;
    let invoice_cents: Vec<InvoiceCents> = invoices
        .iter()
        .map(|inv| InvoiceCents {
            id: inv.id.clone(),
            amount_cents: (inv.invoice_amount * 100.0).round() as i64,
            original_amount: inv.invoice_amount,
        })
        .collect();

    // 计算高优先级 id 集合
    let high_ids: HashSet<String> = invoices
        .iter()
        .filter(|inv| is_high_priority(inv, current_ym))
        .map(|inv| inv.id.clone())
        .collect();

    // 主路径：分组 + 位掩码 DP
    if let Some(allocation) = grouped_allocate(&invoice_cents, target_cents, &high_ids) {
        return Ok(build_result(
            &allocation,
            &invoice_cents,
            total_invoice_amount,
            target_amount,
        ));
    }

    // 回退路径：旧 greedy + 元级 DP（超大目标或发票数超限时）
    if let Some(allocation) = greedy_allocate(target_cents, &invoice_cents) {
        return Ok(build_result(
            &allocation,
            &invoice_cents,
            total_invoice_amount,
            target_amount,
        ));
    }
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
    let amounts: Vec<usize> = invoice_cents
        .iter()
        .map(|inv| (inv.amount_cents / 100) as usize)
        .collect();

    // DP: dp[j] = max amount achievable with capacity j
    // choice[j] = last item index for the optimal subset (u16::MAX = none)
    let mut dp = vec![0usize; target_yuan + 1];
    let mut choice: Vec<u16> = vec![u16::MAX; target_yuan + 1];

    for (i, &w) in amounts.iter().enumerate() {
        if w == 0 || w > target_yuan {
            continue;
        }
        for j in (w..=target_yuan).rev() {
            let new_val = dp[j - w] + w;
            if new_val > dp[j] {
                dp[j] = new_val;
                choice[j] = i as u16;
            }
        }
    }

    // Backtrack via last-index chain
    let mut chosen_ids: HashSet<String> = HashSet::new();
    let mut cur = target_yuan;
    while cur > 0 && choice[cur] != u16::MAX {
        let i = choice[cur] as usize;
        if chosen_ids.contains(&invoice_cents[i].id) {
            break;
        }
        chosen_ids.insert(invoice_cents[i].id.clone());
        cur -= amounts[i];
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

/// 是否为高优先级（餐饮 + 月差 >= 3）
fn is_high_priority(inv: &InvoiceInput, current_ym: Option<(i32, i32)>) -> bool {
    let is_catering = inv
        .invoice_category
        .as_deref()
        .is_some_and(|category| category.contains("餐饮服务"))
        || inv.invoice_content.contains("餐饮服务")
        || inv
            .invoice_content
            .split('、')
            .any(|item| matches!(item.trim(), "餐饮费" | "餐饮餐费" | "餐费"));
    if !is_catering {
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

/// last[j] 的哨兵值，表示该金额不可达。发票索引上限 127，255 不会冲突。
const DP_SENTINEL: u8 = 255;

#[derive(Debug)]
struct SubsetSumResult {
    chosen_ids: HashSet<String>,
    chosen_sum_cents: i64,
}

/// 1D 子集和 DP：用 last-index 回溯法代替位掩码存储。
/// 内存 O(cap) 单字节数组，相比 u128 位掩码减少约 32 倍。
/// 在 group 中求子集和最接近 target 的子集（最小和 >= target）。
/// 返回 None 表示不适用（超出容量限制），调用者应回退元级 DP。
fn subset_sum_dp_bitmask(
    group: &[InvoiceCents],
    target_cents: i64,
) -> Option<SubsetSumResult> {
    if target_cents < 0 {
        return None;
    }
    if group.len() > BITMASK_DP_MAX_INVOICES {
        return None;
    }

    if target_cents == 0 {
        return Some(SubsetSumResult {
            chosen_ids: HashSet::new(),
            chosen_sum_cents: 0,
        });
    }

    let sum_all: i64 = group.iter().map(|i| i.amount_cents.max(0)).sum();
    if sum_all < target_cents {
        return None;
    }
    let max_amt: i64 = group.iter().map(|i| i.amount_cents).max().unwrap_or(0);
    // 最小 >= target 的子集和 <= target + max_amt（去掉一张仍 ≥ target 会矛盾最小性）
    let upper = (target_cents + max_amt).min(sum_all);
    if upper > BITMASK_DP_MAX_CENTS {
        return None;
    }

    let cap = upper as usize;

    // last[j] = 最后加入的物品索引；DP_SENTINEL 表示该金额不可达
    // last[0] = 0，表示空集可达（0 不会被当作物品索引读取）
    let mut last: Vec<u8> = vec![DP_SENTINEL; cap + 1];
    last[0] = 0;

    for (i, inv) in group.iter().enumerate() {
        if inv.amount_cents <= 0 {
            continue;
        }
        let w = inv.amount_cents as usize;
        if w > cap {
            continue;
        }
        for j in (w..=cap).rev() {
            if last[j] == DP_SENTINEL && last[j - w] != DP_SENTINEL {
                last[j] = i as u8;
            }
        }
    }

    // 找最小的 j >= target 且可达
    let target_u = target_cents as usize;
    let best_j = (target_u..=cap).find(|&j| last[j] != DP_SENTINEL)?;

    // 回溯重建子集
    let mut chosen_ids = HashSet::new();
    let mut cur = best_j;
    while cur > 0 {
        let idx = last[cur] as usize;
        chosen_ids.insert(group[idx].id.clone());
        cur -= group[idx].amount_cents as usize;
    }

    Some(SubsetSumResult {
        chosen_ids,
        chosen_sum_cents: best_j as i64,
    })
}

/// 根据"最小子集和 >= target"的 DP 结果构造分配：
/// 子集最小的那张做 partial（金额 - gap），其余子集成员全满用，非子集 0。
/// 当 chosen_sum == target 时整体全满用。
fn fill_allocation_from_chosen(
    group: &[InvoiceCents],
    chosen_ids: &HashSet<String>,
    chosen_sum_cents: i64,
    target_cents: i64,
) -> HashMap<String, i64> {
    let mut allocation: HashMap<String, i64> = HashMap::new();
    let gap = chosen_sum_cents - target_cents;

    let mut smallest_id: Option<String> = None;
    if gap > 0 {
        let mut chosen_arr: Vec<&InvoiceCents> = group
            .iter()
            .filter(|inv| chosen_ids.contains(&inv.id))
            .collect();
        chosen_arr.sort_by_key(|inv| inv.amount_cents);
        if let Some(inv) = chosen_arr.first() {
            smallest_id = Some(inv.id.clone());
        }
    }

    for inv in group {
        if !chosen_ids.contains(&inv.id) {
            allocation.insert(inv.id.clone(), 0);
        } else if Some(&inv.id) == smallest_id.as_ref() {
            allocation.insert(inv.id.clone(), inv.amount_cents - gap);
        } else {
            allocation.insert(inv.id.clone(), inv.amount_cents);
        }
    }
    allocation
}

/// 分组分配：高优先级（餐饮+近过期）放 H，其余放 L。
/// sum(H) > target：只在 H 中求解，L 全为 0。
/// sum(H) <= target：H 全满用，剩余由 L 补齐。
fn grouped_allocate(
    invoice_cents: &[InvoiceCents],
    target_cents: i64,
    high_ids: &HashSet<String>,
) -> Option<HashMap<String, i64>> {
    let (high, low): (Vec<InvoiceCents>, Vec<InvoiceCents>) = invoice_cents
        .iter()
        .cloned()
        .partition(|inv| high_ids.contains(&inv.id));

    let sum_h: i64 = high.iter().map(|i| i.amount_cents).sum();

    if sum_h > target_cents {
        // Case A：只在 H 中求解
        let dp = subset_sum_dp_bitmask(&high, target_cents)?;
        let mut alloc = fill_allocation_from_chosen(
            &high,
            &dp.chosen_ids,
            dp.chosen_sum_cents,
            target_cents,
        );
        for inv in &low {
            alloc.entry(inv.id.clone()).or_insert(0);
        }
        Some(alloc)
    } else {
        // Case B/C：H 全部满用，L 补余额
        let remaining = target_cents - sum_h;
        let mut allocation: HashMap<String, i64> = HashMap::new();
        for inv in &high {
            allocation.insert(inv.id.clone(), inv.amount_cents);
        }
        if remaining == 0 {
            for inv in &low {
                allocation.insert(inv.id.clone(), 0);
            }
            return Some(allocation);
        }
        let dp = subset_sum_dp_bitmask(&low, remaining)?;
        let alloc_l = fill_allocation_from_chosen(
            &low,
            &dp.chosen_ids,
            dp.chosen_sum_cents,
            remaining,
        );
        for (id, amt) in alloc_l {
            allocation.insert(id, amt);
        }
        Some(allocation)
    }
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
            invoice_category: None,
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
    fn test_is_high_priority_restaurant_under_general_service_category() {
        for content in ["餐饮费", "餐饮餐费", "餐饮服务", "饮品、餐饮餐费"] {
            let mut inv = make_inv("a", 100.0, content, Some("2026-01-05"));
            inv.invoice_category = Some("生产生活服务".into());
            assert!(is_high_priority(&inv, Some((2026, 4))), "{content}");
        }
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
    fn test_bitmask_dp_min_ge_target() {
        // target 150，发票 [60,40,40,40]，最小 ≥ 150 为 60+40+40+40=180
        let group = vec![ic("a", 6000), ic("b", 4000), ic("c", 4000), ic("d", 4000)];
        let result = subset_sum_dp_bitmask(&group, 15000).unwrap();
        assert_eq!(result.chosen_sum_cents, 18000);
        assert_eq!(result.chosen_ids.len(), 4);
    }

    #[test]
    fn test_bitmask_dp_single_item_covers_target() {
        // target 99，发票 [110,33.63,59.80,71.66]，最小 ≥ 99 为 33.63+71.66=105.29
        let group = vec![ic("a", 11000), ic("b", 3363), ic("c", 5980), ic("d", 7166)];
        let result = subset_sum_dp_bitmask(&group, 9900).unwrap();
        assert_eq!(result.chosen_sum_cents, 10529);
        assert_eq!(result.chosen_ids, HashSet::from(["b".into(), "d".into()]));
    }

    #[test]
    fn test_bitmask_dp_empty_group_zero_target() {
        let group: Vec<InvoiceCents> = vec![];
        let result = subset_sum_dp_bitmask(&group, 0).unwrap();
        assert_eq!(result.chosen_sum_cents, 0);
        assert!(result.chosen_ids.is_empty());
    }

    #[test]
    fn test_bitmask_dp_empty_group_nonzero_target_unreachable() {
        let group: Vec<InvoiceCents> = vec![];
        assert!(subset_sum_dp_bitmask(&group, 10000).is_none());
    }

    #[test]
    fn test_bitmask_dp_single_oversized_item_covers() {
        let group = vec![ic("big", 50000)];
        let result = subset_sum_dp_bitmask(&group, 10000).unwrap();
        assert_eq!(result.chosen_sum_cents, 50000);
        assert_eq!(result.chosen_ids, HashSet::from(["big".into()]));
    }

    #[test]
    fn test_bitmask_dp_target_unreachable() {
        let group = vec![ic("a", 100)];
        assert!(subset_sum_dp_bitmask(&group, 3_000_000).is_none());
    }

    #[test]
    fn test_bitmask_dp_rejects_oversized_upper() {
        // sum_all + max_amt > BITMASK_DP_MAX_CENTS 时回退
        let big = 1_500_000i64;
        let group = vec![ic("a", big), ic("b", big)];
        assert!(subset_sum_dp_bitmask(&group, big + 10).is_none());
    }

    #[test]
    fn test_bitmask_dp_rejects_too_many_invoices() {
        let group: Vec<InvoiceCents> = (0..130)
            .map(|i| ic(&format!("i{}", i), 100))
            .collect();
        assert!(subset_sum_dp_bitmask(&group, 10000).is_none());
    }

    fn make_params(target: f64, ym: Option<&str>, invs: Vec<InvoiceInput>) -> AllocateParams {
        AllocateParams {
            target_amount: target,
            current_ym: ym.map(|s| s.to_string()),
            invoices: invs,
        }
    }

    fn get_reimb(result: &AllocateResult, id: &str) -> f64 {
        result
            .allocations
            .iter()
            .find(|a| a.invoice_id == id)
            .map(|a| a.reimbursement_amount)
            .unwrap_or(0.0)
    }

    #[test]
    fn test_grouped_high_exceeds_target_low_zero() {
        // H=[200,150] sum=350>180, L=[100]；期望 L=0，H 合计 180
        let params = make_params(180.0, Some("2026-04"), vec![
            make_inv("h1", 200.0, "餐饮服务", Some("2025-12-01")),
            make_inv("h2", 150.0, "餐饮服务", Some("2025-12-01")),
            make_inv("l1", 100.0, "技术服务费", None),
        ]);
        let result = allocate(params).unwrap();
        let sum_h = get_reimb(&result, "h1") + get_reimb(&result, "h2");
        assert!((sum_h - 180.0).abs() < 0.01, "sum_h={}", sum_h);
        assert_eq!(get_reimb(&result, "l1"), 0.0);
    }

    #[test]
    fn test_grouped_high_equals_target() {
        let params = make_params(200.0, Some("2026-04"), vec![
            make_inv("h1", 200.0, "餐饮服务", Some("2025-12-01")),
            make_inv("l1", 300.0, "技术服务费", None),
        ]);
        let result = allocate(params).unwrap();
        assert_eq!(get_reimb(&result, "h1"), 200.0);
        assert_eq!(get_reimb(&result, "l1"), 0.0);
    }

    #[test]
    fn test_grouped_high_below_target_fills_from_low() {
        // H=100, L=[200,50], target=250；H 全满，L 补 150
        let params = make_params(250.0, Some("2026-04"), vec![
            make_inv("h1", 100.0, "餐饮服务", Some("2025-12-15")),
            make_inv("l1", 200.0, "技术服务费", None),
            make_inv("l2", 50.0, "差旅费", None),
        ]);
        let result = allocate(params).unwrap();
        assert_eq!(get_reimb(&result, "h1"), 100.0);
        let l_total = get_reimb(&result, "l1") + get_reimb(&result, "l2");
        assert!((l_total - 150.0).abs() < 0.01, "l_total={}", l_total);
    }

    #[test]
    fn test_no_high_priority_falls_back_to_dp() {
        // 无高优先级发票，退化为 L-only DP
        let params = make_params(150.0, Some("2026-04"), vec![
            make_inv("a", 100.0, "技术服务费", None),
            make_inv("b", 80.0, "餐饮服务", Some("2026-02-01")), // 月差 2，非高优
        ]);
        let result = allocate(params).unwrap();
        let total = get_reimb(&result, "a") + get_reimb(&result, "b");
        assert!((total - 150.0).abs() < 0.01, "total={}", total);
    }

    #[test]
    fn test_target_zero_all_zero() {
        let params = make_params(0.0, Some("2026-04"), vec![
            make_inv("a", 100.0, "技术服务费", None),
        ]);
        let result = allocate(params).unwrap();
        assert_eq!(get_reimb(&result, "a"), 0.0);
    }

    #[test]
    fn test_target_exceeds_sum_errors() {
        let params = make_params(200.0, None, vec![
            make_inv("a", 100.0, "", None),
        ]);
        assert!(allocate(params).is_err());
    }

    #[test]
    fn test_scenario_700_with_one_high_priority_catering() {
        let mut inv_601 = make_inv("601", 601.0, "餐饮费", Some("2026-01-01"));
        inv_601.invoice_category = Some("餐饮服务".into());
        let params = AllocateParams {
            target_amount: 700.0,
            current_ym: Some("2026-04".into()),
            invoices: vec![
                make_inv("110", 110.0, "餐饮服务", Some("2026-02-09")),
                inv_601,
                make_inv("33", 33.63, "零食", Some("2026-04-02")),
                make_inv("59", 59.80, "零食", Some("2026-04-10")),
                make_inv("71", 71.66, "饮品、零食", Some("2026-04-02")),
                make_inv("174", 174.36, "饮品、零食", Some("2026-04-02")),
                make_inv("272", 272.84, "零食、饮品", Some("2026-04-10")),
            ],
        };
        let res = allocate(params).unwrap();
        for a in &res.allocations {
            eprintln!("id={} amt={} reimb={}", a.invoice_id, a.invoice_amount, a.reimbursement_amount);
        }
        let total: f64 = res.allocations.iter().map(|a| a.reimbursement_amount).sum();
        eprintln!("total reimb = {}", total);
        assert!((total - 700.0).abs() < 0.01, "total {} != 700", total);
        assert_eq!(get_reimb(&res, "601"), 601.0);
    }
}
