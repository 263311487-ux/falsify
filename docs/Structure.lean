-- Lean 4.24 core. A deterministic machine starts afresh for each word.
-- Its exact integer reading starts at zero and accumulates step outputs.
-- State separation is a necessary condition for fitting observations.
-- These results do not identify a physical mechanism, validate the
-- observations, or certify the implementation of any search.
namespace Structure

variable {α Q : Type}

-- Each step sees the current state and the next letter. If a step consults
-- an accumulated total, that total must itself be part of the state.
structure Machine (α Q : Type) where
  start : Q
  step : Q → α → Q × Int

namespace Machine

def run (M : Machine α Q) : Q → List α → Q × Int
  | q, [] => (q, 0)
  | q, a :: xs =>
    let (next, out) := M.step q a
    let (last, rest) := M.run next xs
    (last, out + rest)

def state (M : Machine α Q) (w : List α) := (M.run M.start w).1

def reading (M : Machine α Q) (w : List α) := (M.run M.start w).2

end Machine

-- Lean 4.24's general cancellation lemmas use propext. Work directly with
-- signed differences of naturals to keep the statements below axiom-free.
open Int (subNatNat ofNat negSucc)

private theorem offset (m n : Nat) :
    subNatNat m.succ n.succ = subNatNat m n := by
  unfold subNatNat
  rw [Nat.succ_sub_succ_eq_sub, Nat.succ_sub_succ_eq_sub]

private theorem nonneg (m : Nat) : subNatNat m 0 = ofNat m := by
  unfold subNatNat
  rw [Nat.zero_sub]
  rfl

-- Reduce a signed difference to either (m, 0) or (0, n+1).
private theorem reduce (P : Nat → Nat → Prop) (positive : ∀ m, P m 0)
    (negative : ∀ n : Nat, P 0 n.succ) (strip : ∀ m n, P m n → P m.succ n.succ) :
    ∀ m n, P m n := by
  intro m
  induction m with
  | zero =>
    intro n
    cases n with
    | zero => exact positive _
    | succ n => exact negative _
  | succ m ih =>
    intro n
    cases n with
    | zero => exact positive _
    | succ n => exact strip m n (ih n)

private theorem addDiff (m n p q : Nat) :
    subNatNat m n + subNatNat p q = subNatNat (m + p) (n + q) := by
  revert m n p q
  apply reduce
  · intro m
    rw [nonneg]
    apply reduce
    · intro p
      rw [nonneg, nonneg]
      rfl
    · intro q
      rw [Nat.zero_add]
      rfl
    · intro p q ih
      rw [offset, Nat.add_succ m p, Nat.add_succ 0 q, offset, ih]
  · intro n
    apply reduce
    · intro p
      rw [nonneg, Nat.zero_add]
      rfl
    · intro q
      rw [Nat.succ_add]
      rfl
    · intro p q ih
      rw [offset, Nat.add_succ 0 p, Nat.add_succ n.succ q, offset, ih]
  · intro m n ih p q
    rw [offset, Nat.succ_add m p, Nat.succ_add n q, offset, ih]

private theorem signed (x : Int) : ∃ m n, x = subNatNat m n := by
  cases x with
  | ofNat m => exact ⟨m, 0, (nonneg m).symm⟩
  | negSucc n => exact ⟨0, n.succ, rfl⟩

private theorem assoc (x y z : Int) : x + y + z = x + (y + z) := by
  obtain ⟨m, n, rfl⟩ := signed x
  obtain ⟨p, q, rfl⟩ := signed y
  obtain ⟨r, s, rfl⟩ := signed z
  rw [addDiff, addDiff, addDiff, addDiff, Nat.add_assoc, Nat.add_assoc]

private theorem comm (x y : Int) : x + y = y + x := by
  obtain ⟨m, n, rfl⟩ := signed x
  obtain ⟨p, q, rfl⟩ := signed y
  rw [addDiff, addDiff, Nat.add_comm m p, Nat.add_comm n q]

private theorem cancel (x y : Int) : x + y - y = x := by
  have inv : y + -y = 0 := by
    cases y with
    | ofNat n =>
      cases n with
      | zero => rfl
      | succ n => exact Int.subNatNat_self n.succ
    | negSucc n => exact Int.subNatNat_self n.succ
  rw [Int.sub_eq_add_neg, assoc, inv, Int.add_zero]

namespace Machine

private theorem append (M : Machine α Q) (q : Q) (p s : List α) :
    (M.run q (p ++ s)).2 = (M.run q p).2 + (M.run (M.run q p).1 s).2 := by
  induction p generalizing q with
  | nil =>
    change (M.run q s).2 = 0 + (M.run q s).2
    rw [comm, Int.add_zero]
  | cons a p ih =>
    let t := M.step q a
    change t.2 + (M.run t.1 (p ++ s)).2 =
      t.2 + (M.run t.1 p).2 + (M.run (M.run t.1 p).1 s).2
    rw [ih, assoc]

-- Subtract each prefix's own total to isolate the common continuation.
theorem increment (M : Machine α Q) (p s : List α) :
    M.reading (p ++ s) - M.reading p = (M.run (M.state p) s).2 := by
  unfold reading state
  rw [append, comm, cancel]

-- Four exact observations suffice. Equal increments on one suffix do
-- not entail equal states or even agreement on a different suffix.
theorem separate (M : Machine α Q) (f : List α → Int) (p q s : List α)
    (left : M.reading p = f p) (right : M.reading q = f q)
    (leftExt : M.reading (p ++ s) = f (p ++ s))
    (rightExt : M.reading (q ++ s) = f (q ++ s))
    (diff : f (p ++ s) - f p ≠ f (q ++ s) - f q) :
    M.state p ≠ M.state q := by
  intro same
  apply diff
  rw [← leftExt, ← rightExt, ← left, ← right, increment, increment, same]

end Machine

inductive Letter where
  | A | B

open Letter

-- B flips the gate, initially closed. Only A behind an open gate counts.
def toggle : Machine Letter Bool where
  start := false
  step
    | openGate, B => (!openGate, 0)
    | openGate, A => (openGate, if openGate then 1 else 0)

-- BA and BAB both read 1. Adding A yields 2 and 1. Any machine fitting
-- these four observations needs at least two reachable states.
theorem gate_requires_memory (M : Machine Letter Q)
    (ba : M.reading [B, A] = toggle.reading [B, A])
    (bab : M.reading [B, A, B] = toggle.reading [B, A, B])
    (baa : M.reading [B, A, A] = toggle.reading [B, A, A])
    (baba : M.reading [B, A, B, A] = toggle.reading [B, A, B, A]) :
    M.state [B, A] ≠ M.state [B, A, B] := by
  apply M.separate toggle.reading [B, A] [B, A, B] [A] ba bab baa baba
  decide

-- B and BA both open the gate. Final totals after appending A differ
-- even though the increments and states agree.
theorem totals_can_mislead :
    toggle.state [B] = toggle.state [B, A] ∧
    toggle.reading [B, A] ≠ toggle.reading [B, A, A] ∧
    toggle.reading [B, A] - toggle.reading [B] =
      toggle.reading [B, A, A] - toggle.reading [B, A] := by
  exact ⟨rfl, by decide, rfl⟩

-- A failed attempt to separate two histories need not settle anything.
-- Appending B ties on the same pair that appending A distinguished.
theorem one_tie_is_inconclusive :
    toggle.reading [B, A, B] - toggle.reading [B, A] =
      toggle.reading [B, A, B, B] - toggle.reading [B, A, B] ∧
    toggle.state [B, A] ≠ toggle.state [B, A, B] := by
  exact ⟨rfl, gate_requires_memory toggle rfl rfl rfl rfl⟩

-- The +A+ends(ABAA) trial. Matching the last two letters only after
-- consuming AB enforces length at least four and disallows overlap.
def countA : List Letter → Int
  | [] => 0
  | A :: xs => 1 + countA xs
  | B :: xs => countA xs

def bonus : List Letter → Int
  | A :: B :: xs =>
    match xs.reverse with
    | A :: A :: _ => 1
    | _ => 0
  | _ => 0

def endpoints (w : List Letter) := countA w + bonus w

private theorem reverseAppend (xs ys acc : List Letter) :
    (xs ++ ys).reverseAux acc = ys.reverseAux (xs.reverseAux acc) := by
  induction xs generalizing acc with
  | nil => rfl
  | cons x xs ih => exact ih (x :: acc)

private theorem twoMore (xs : List Letter) : countA (xs ++ [A, A]) = countA xs + 2 := by
  induction xs with
  | nil => rfl
  | cons a xs ih =>
    cases a with
    | A =>
      change 1 + countA (xs ++ [A, A]) = 1 + countA xs + 2
      rw [ih, assoc]
    | B => exact ih

-- The middle can be arbitrarily long. Both prefixes have the same A and B
-- counts, the same trailing letters and the same total before the probe.
theorem endpoint_probe (middle : List Letter) :
    let p := A :: B :: (middle ++ [B])
    let q := B :: A :: (middle ++ [B])
    endpoints p = endpoints q ∧
    endpoints (p ++ [A, A]) - endpoints p = 3 ∧
    endpoints (q ++ [A, A]) - endpoints q = 2 := by
  intro p q
  have bp : bonus p = 0 := by
    unfold p
    rw [bonus, List.reverse]
    rw [reverseAppend]
    rfl
  have ep : bonus (p ++ [A, A]) = 1 := by
    unfold p
    rw [List.cons_append, List.cons_append]
    rw [bonus, List.reverse]
    rw [reverseAppend]
    rfl
  have bq : bonus q = 0 := rfl
  have eq : bonus (q ++ [A, A]) = 0 := rfl
  unfold endpoints
  rw [bp, bq, ep, eq, twoMore, twoMore, Int.add_zero, Int.add_zero, Int.add_zero]
  refine ⟨rfl, ?_, ?_⟩
  · rw [assoc, comm, cancel]
    rfl
  · rw [comm, cancel]

theorem endpoints_require_memory (M : Machine Letter Q) (middle : List Letter) :
    let p := A :: B :: (middle ++ [B])
    let q := B :: A :: (middle ++ [B])
    let s := [A, A]
    M.reading p = endpoints p → M.reading q = endpoints q →
    M.reading (p ++ s) = endpoints (p ++ s) →
    M.reading (q ++ s) = endpoints (q ++ s) →
    M.state p ≠ M.state q := by
  intro p q s hp hq hps hqs
  apply M.separate endpoints p q s hp hq hps hqs
  obtain ⟨_, left, right⟩ := endpoint_probe middle
  exact fun same => (by decide : (3 : Int) ≠ 2) (left.symm.trans (same.trans right))

-- A machine may also know total length and the current reading. Even with
-- these, no fixed trailing window can suffice for this rule on all inputs.
theorem no_fixed_window (M : Machine Letter Q) (k : Nat)
    (fits : ∀ w, M.reading w = endpoints w) :
    ¬ ∀ u v t : List Letter, u.length = v.length → k ≤ t.length →
      M.reading (u ++ t) = M.reading (v ++ t) → M.state (u ++ t) = M.state (v ++ t) := by
  intro window
  let middle := List.replicate k B
  have long (n : Nat) : n ≤ (List.replicate n B ++ [B]).length := by
    induction n with
    | zero => exact Nat.zero_le _
    | succ n ih =>
      rw [List.replicate_succ, List.cons_append, List.length_cons]
      exact Nat.succ_le_succ ih
  apply endpoints_require_memory M middle (fits _) (fits _) (fits _) (fits _)
  apply window [A, B] [B, A] (middle ++ [B]) rfl (long k)
  rw [fits, fits]
  exact (endpoint_probe middle).1

private theorem positive_scale (x y : Int) (n : Nat) (hn : n ≠ 0)
    (same : x * ofNat n = y * ofNat n) : x = y := by
  have elim {m k : Nat} (eq : ofNat m = -(ofNat (k.succ * n))) : False := by
    have nz := Nat.ne_of_gt (Nat.mul_pos (Nat.succ_pos k) (Nat.pos_of_ne_zero hn))
    cases t : k.succ * n with
    | zero => exact nz t
    | succ p =>
      rw [t] at eq
      cases eq
  cases x <;> cases y
  · exact congrArg ofNat (Nat.eq_of_mul_eq_mul_right (Nat.pos_of_ne_zero hn) (Int.ofNat.inj same))
  · exact False.elim (elim same)
  · exact False.elim (elim same.symm)
  · exact congrArg negSucc (Nat.succ.inj
      (Nat.eq_of_mul_eq_mul_right (Nat.pos_of_ne_zero hn)
        (Int.ofNat.inj (Int.neg_inj.mp same))))

private theorem scale (x y z : Int) (hz : z ≠ 0) (same : x * z = y * z) : x = y := by
  cases z with
  | ofNat n => exact positive_scale x y n (fun h => hz (congrArg ofNat h)) same
  | negSucc n =>
    have flip (a : Int) : a * negSucc n = -(a * ofNat n.succ) := by
      cases a with
      | ofNat => rfl
      | negSucc m => exact (Int.neg_neg (ofNat (m.succ * n.succ))).symm
    rw [flip, flip] at same
    exact positive_scale x y n.succ (Nat.ne_of_gt (Nat.succ_pos n)) (Int.neg_inj.mp same)

-- Fix both the baseline and the feature. This identifies at most one
-- integer coefficient. The observed value can still be impossible to fit.
def model (b g : List α → Int) (k : Int) (w : List α) := b w + k * g w

theorem coefficient_unique (b g : List α → Int) (w : List α) (k j y : Int)
    (active : g w ≠ 0) (first : model b g k w = y) (second : model b g j w = y) :
    k = j := by
  apply scale k j (g w) active
  have same := first.trans second.symm
  unfold model at same
  rw [comm (b w), comm (b w)] at same
  rw [← cancel (k * g w) (b w), same, cancel]

-- If the feature is invisible on all of history, even different
-- coefficients have equal predictions there.
theorem invisible_history (b g : List α → Int) (seen : List (List α))
    (hidden : ∀ w ∈ seen, g w = 0) (k j : Int) :
    ∀ w ∈ seen, model b g k w = model b g j w := by
  intro w h
  unfold model
  rw [hidden w h, Int.mul_zero, Int.mul_zero]

#print axioms Machine.increment
#print axioms Machine.separate
#print axioms gate_requires_memory
#print axioms totals_can_mislead
#print axioms one_tie_is_inconclusive
#print axioms endpoint_probe
#print axioms endpoints_require_memory
#print axioms no_fixed_window
#print axioms coefficient_unique
#print axioms invisible_history

end Structure
