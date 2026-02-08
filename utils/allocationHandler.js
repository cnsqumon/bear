/**
 * 实报金额分配算法（贪心优先 + 动态规划兜底）
 *
 * 问题建模为 0-1 背包变体：
 * - 每张发票是一个"物品"，重量/价值 = 发票金额
 * - 背包容量 = 目标实报金额
 * - 目标：选择子集使金额之和尽可能接近目标，至多一张部分使用
 *
 * @param {number} targetAmount - 目标实报金额（元）
 * @param {Array<{id: string, invoiceAmount: number}>} invoices - 发票列表
 * @returns {Object} AllocationResult
 */
function allocate(targetAmount, invoices) {
  if (targetAmount < 0) {
    throw new Error('目标实报金额不能为负数');
  }

  if (!invoices || invoices.length === 0) {
    throw new Error('发票列表不能为空');
  }

  for (const inv of invoices) {
    if (!inv.invoiceAmount || inv.invoiceAmount <= 0) {
      throw new Error('所有发票的金额必须已填写且为正数');
    }
  }

  const totalInvoiceAmount = invoices.reduce((s, inv) => s + inv.invoiceAmount, 0);

  if (targetAmount > totalInvoiceAmount + 0.001) {
    throw new Error('目标实报金额不能超过合计发票金额');
  }

  // 特殊情况：目标为 0
  if (targetAmount === 0) {
    return {
      allocations: invoices.map((inv) => ({
        invoiceId: inv.id,
        invoiceAmount: inv.invoiceAmount,
        reimbursementAmount: 0,
      })),
      totalInvoiceAmount: round2(totalInvoiceAmount),
      totalReimbursement: 0,
    };
  }

  // 转为整数分计算，避免浮点精度问题
  const targetCents = Math.round(targetAmount * 100);
  const invoiceCents = invoices.map((inv) => ({
    id: inv.id,
    amountCents: Math.round(inv.invoiceAmount * 100),
    originalAmount: inv.invoiceAmount,
  }));

  // 尝试贪心分配
  const greedyResult = greedyAllocate(targetCents, invoiceCents);
  if (greedyResult) {
    return buildResult(greedyResult, invoiceCents, totalInvoiceAmount, targetAmount);
  }

  // 贪心失败，使用 DP 求解
  const dpResult = dpAllocate(targetCents, invoiceCents);
  return buildResult(dpResult, invoiceCents, totalInvoiceAmount, targetAmount);
}

/**
 * 贪心分配：按金额降序选择发票
 * @returns {Map<string, number>|null} id -> reimbursementCents, or null if suboptimal
 */
function greedyAllocate(targetCents, invoiceCents) {
  const sorted = [...invoiceCents].sort((a, b) => b.amountCents - a.amountCents);
  const allocation = new Map();
  let remaining = targetCents;

  // 先尝试精确匹配：选择金额 <= remaining 的发票全额使用
  for (const inv of sorted) {
    if (remaining <= 0) break;
    if (inv.amountCents <= remaining) {
      allocation.set(inv.id, inv.amountCents);
      remaining -= inv.amountCents;
    }
  }

  if (remaining === 0) {
    // 完美匹配
    for (const inv of invoiceCents) {
      if (!allocation.has(inv.id)) {
        allocation.set(inv.id, 0);
      }
    }
    return allocation;
  }

  // 还有剩余，找一张未选中的发票部分使用
  for (const inv of sorted) {
    if (!allocation.has(inv.id) && inv.amountCents >= remaining) {
      allocation.set(inv.id, remaining);
      remaining = 0;
      break;
    }
  }

  if (remaining === 0) {
    for (const inv of invoiceCents) {
      if (!allocation.has(inv.id)) {
        allocation.set(inv.id, 0);
      }
    }
    return allocation;
  }

  // 贪心无法满足（不应发生，但作为安全措施）
  // 回退：从已选中的发票中找一张替换为更大的未选中发票
  return null;
}

/**
 * 动态规划分配：0-1 背包变体
 * 将金额精度降低到元级别以控制 DP 表大小
 */
function dpAllocate(targetCents, invoiceCents) {
  // 转为元级别整数
  const targetYuan = Math.floor(targetCents / 100);
  const n = invoiceCents.length;
  const amounts = invoiceCents.map((inv) => Math.floor(inv.amountCents / 100));

  // DP: dp[j] = 容量 j 时能装入的最大金额（元）
  const dp = new Array(targetYuan + 1).fill(0);
  // 记录选择路径
  const selected = Array.from({ length: n }, () => new Uint8Array(targetYuan + 1));

  for (let i = 0; i < n; i++) {
    for (let j = targetYuan; j >= amounts[i]; j--) {
      if (dp[j - amounts[i]] + amounts[i] > dp[j]) {
        dp[j] = dp[j - amounts[i]] + amounts[i];
        selected[i][j] = 1;
      }
    }
  }

  // 回溯找到选中的发票
  const chosenIds = new Set();
  let j = targetYuan;
  for (let i = n - 1; i >= 0; i--) {
    if (selected[i][j]) {
      chosenIds.add(invoiceCents[i].id);
      j -= amounts[i];
    }
  }

  // 计算选中子集的精确金额（分）
  let chosenTotal = 0;
  for (const inv of invoiceCents) {
    if (chosenIds.has(inv.id)) {
      chosenTotal += inv.amountCents;
    }
  }

  const allocation = new Map();

  if (chosenTotal >= targetCents) {
    // 选中子集金额 >= 目标，需要一张部分使用
    let assigned = 0;
    const chosenArr = invoiceCents.filter((inv) => chosenIds.has(inv.id));
    // 按金额升序，最后一张部分使用
    chosenArr.sort((a, b) => a.amountCents - b.amountCents);

    for (const inv of chosenArr) {
      const needed = targetCents - assigned;
      if (needed <= 0) {
        allocation.set(inv.id, 0);
      } else if (inv.amountCents <= needed) {
        allocation.set(inv.id, inv.amountCents);
        assigned += inv.amountCents;
      } else {
        allocation.set(inv.id, needed);
        assigned += needed;
      }
    }
  } else {
    // 选中子集金额 < 目标，全额使用选中的，再找一张部分补足
    for (const inv of invoiceCents) {
      if (chosenIds.has(inv.id)) {
        allocation.set(inv.id, inv.amountCents);
      }
    }

    const gap = targetCents - chosenTotal;
    // 找一张未选中的、金额 >= gap 的发票，部分使用
    const candidates = invoiceCents
      .filter((inv) => !chosenIds.has(inv.id) && inv.amountCents >= gap)
      .sort((a, b) => a.amountCents - b.amountCents);

    if (candidates.length > 0) {
      allocation.set(candidates[0].id, gap);
    } else {
      // 找不到单张补足的，选金额最大的未选中发票全额使用，递归处理
      const remaining = invoiceCents
        .filter((inv) => !chosenIds.has(inv.id))
        .sort((a, b) => b.amountCents - a.amountCents);

      if (remaining.length > 0) {
        allocation.set(remaining[0].id, Math.min(remaining[0].amountCents, gap));
      }
    }
  }

  // 填充未分配的发票为 0
  for (const inv of invoiceCents) {
    if (!allocation.has(inv.id)) {
      allocation.set(inv.id, 0);
    }
  }

  return allocation;
}

function buildResult(allocation, invoiceCents, totalInvoiceAmount, targetAmount) {
  const allocations = invoiceCents.map((inv) => ({
    invoiceId: inv.id,
    invoiceAmount: inv.originalAmount,
    reimbursementAmount: round2((allocation.get(inv.id) || 0) / 100),
  }));

  return {
    allocations,
    totalInvoiceAmount: round2(totalInvoiceAmount),
    totalReimbursement: round2(targetAmount),
  };
}

function round2(num) {
  return Math.round(num * 100) / 100;
}

module.exports = { allocate };
