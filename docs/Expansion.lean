-- Lean 4.24 core. Finite words, exact deterministic integer readings.
-- The empty word has baseline zero for reconstruction and table repair.
-- A coefficient is unique in the interval-sum representation. This does
-- not establish a physical cause, sparsity, reliable data, or sufficient
-- probe budget. The operational search and its JavaScript are outside
-- these proofs.

namespace Expansion

open Int (subNatNat ofNat negSucc)

-- The corresponding convenience lemmas in Lean 4.24 depend on propext.
-- Cancel a common offset on the two natural parts of a signed integer.
private theorem offset (m n k : Nat) :
    subNatNat (m + k) (n + k) = subNatNat m n := by
  induction k with
  | zero => rfl
  | succ k ih =>
    unfold subNatNat at *
    rw [Nat.add_succ, Nat.add_succ, Nat.succ_sub_succ_eq_sub,
      Nat.succ_sub_succ_eq_sub, ih]

private theorem positive (m k : Nat) : subNatNat (m + k) k = ofNat m := by
  have h := offset m 0 k
  rw [Nat.zero_add] at h
  rw [h]
  unfold subNatNat
  rw [Nat.zero_sub]
  rfl

private theorem negative (n k : Nat) : subNatNat k (n.succ + k) = negSucc n := by
  have h := offset 0 n.succ k
  rw [Nat.zero_add] at h
  exact h

private theorem shiftUp (m n k : Nat) :
    subNatNat m n + ofNat k = subNatNat (m + k) n := by
  cases Nat.lt_or_ge m n with
  | inl h =>
    obtain ⟨j, eq⟩ := Nat.le.dest h
    rw [← eq, Nat.succ_add, ← Nat.add_succ, Nat.add_comm m j.succ,
        negative, Nat.add_comm m k, offset]
    rfl
  | inr h =>
    obtain ⟨j, eq⟩ := Nat.le.dest h
    rw [← eq, Nat.add_comm n j, positive, Nat.add_assoc, Nat.add_comm n k,
        ← Nat.add_assoc, positive]
    rfl

private theorem shiftDown (m n k : Nat) :
    subNatNat m n + negSucc k = subNatNat m (n + k.succ) := by
  cases Nat.lt_or_ge m n with
  | inl h =>
    obtain ⟨j, eq⟩ := Nat.le.dest h
    rw [← eq, Nat.succ_add, ← Nat.add_succ, Nat.add_comm m j.succ, negative,
        Nat.add_assoc, Nat.add_comm m k.succ, ← Nat.add_assoc, Nat.succ_add, negative]
    rfl
  | inr h =>
    obtain ⟨j, eq⟩ := Nat.le.dest h
    rw [← eq, Nat.add_comm n j, positive, Nat.add_comm n k.succ, offset]
    rfl

private theorem cancel (x y : Int) : x + y - y = x := by
  have step (m n : Nat) : subNatNat m n + y - y = subNatNat m n := by
    cases y with
    | ofNat k =>
      cases k with
      | zero => exact (Int.add_zero _).trans (Int.add_zero _)
      | succ j =>
        rw [shiftUp]
        change subNatNat (m + j.succ) n + negSucc j = _
        rw [shiftDown, offset]
    | negSucc j =>
      rw [shiftDown]
      change subNatNat m (n + j.succ) + ofNat j.succ = _
      rw [shiftUp, offset]
  cases x with
  | ofNat m => exact (positive m 0) ▸ step m 0
  | negSucc n => exact step 0 n.succ

private theorem restore (x y : Int) : x - y + y = x := by
  have h := cancel x (-y)
  change x - y + -(-y) = x at h
  rw [Int.neg_neg] at h
  exact h

private theorem sub_self (x : Int) : x - x = 0 := by
  have h := cancel 0 x
  have left : 0 + x = x := by
    cases x with
    | ofNat n => exact congrArg ofNat (Nat.zero_add n)
    | negSucc => rfl
  rw [left] at h
  exact h

variable {α : Type}
abbrev Reading (α : Type) := List α → Int

-- Difference at the last position. Applied twice, from opposite ends,
-- this uses the whole word, drop-last, tail and their common interior.
def delta (f : Reading α) (w : List α) : Int := f w - f w.dropLast

def coefficient (f : Reading α) (w : List α) : Int := delta f w - delta f w.tail

-- Each position starts a distinct suffix, even when texts repeat.
def suffixSum (c : Reading α) : Reading α
  | [] => 0
  | a :: xs => c (a :: xs) + suffixSum c xs

-- Add the suffixes of each nonempty prefix, from longest to shortest.
-- The second argument counts the remaining endpoints.
private def endpoints (c : Reading α) : Nat → List α → Int
  | 0, _ => 0
  | n + 1, w => suffixSum c w + endpoints c n w.dropLast

def expand (c : Reading α) (w : List α) : Int := endpoints c w.length w

private theorem drop_length (a : α) (xs : List α) :
    (a :: xs).dropLast.length = xs.length := by
  induction xs generalizing a with
  | nil => rfl
  | cons b ys ih => exact congrArg Nat.succ (ih b)

private theorem step (c : Reading α) (a : α) (xs : List α) :
    expand c (a :: xs) = suffixSum c (a :: xs) + expand c (a :: xs).dropLast := by
  unfold expand
  rw [drop_length]
  rfl

private theorem telescope (f : Reading α) (w : List α) :
    suffixSum (coefficient f) w = delta f w := by
  induction w with
  | nil => exact (sub_self (f [])).symm
  | cons a xs ih =>
    rw [suffixSum, ih]
    exact restore (delta f (a :: xs)) (delta f xs)

private theorem byLength (P : List α → Prop)
    (step : ∀ w, (∀ t : List α, t.length < w.length → P t) → P w) (w : List α) : P w := by
  suffices ∀ n : Nat, ∀ t : List α, t.length = n → P t from this w.length w rfl
  intro n
  induction n using Nat.strongRecOn with
  | ind n ih =>
    intro t eq
    apply step
    intro u lt
    exact ih u.length (eq ▸ lt) u rfl

private theorem drop_lt (a : α) (xs : List α) :
    (a :: xs).dropLast.length < (a :: xs).length := by
  rw [drop_length]
  exact Nat.lt_succ_self _

-- Sum every nonempty position interval, counting overlaps. A zero value
-- for the empty word fixes the otherwise unidentifiable constant offset.
theorem reconstruct (f : Reading α) (empty : f [] = 0) (w : List α) :
    expand (coefficient f) w = f w := by
  refine byLength (fun t => expand (coefficient f) t = f t) ?_ w
  intro t ih
  cases t with
  | nil => exact empty.symm
  | cons a xs =>
    rw [step, telescope, ih _ (drop_lt a xs)]
    exact restore (f (a :: xs)) (f (a :: xs).dropLast)

private theorem delta_expand (c : Reading α) (w : List α) :
    delta (expand c) w = suffixSum c w := by
  cases w with
  | nil => rfl
  | cons a xs =>
    unfold delta
    rw [step]
    exact cancel _ _

-- A pattern's coefficient is forced by four readings. This includes
-- length one, where the three shorter inputs collapse to the empty word.
theorem recover (c : Reading α) (a : α) (xs : List α) :
    coefficient (expand c) (a :: xs) = c (a :: xs) := by
  unfold coefficient
  rw [delta_expand, delta_expand, suffixSum]
  exact cancel _ _

-- Only the four observations need to agree for this conclusion.
-- For example, a nonzero result excludes all tables omitting this word.
theorem forced (f c : Reading α) (a : α) (xs : List α)
    (full : f (a :: xs) = expand c (a :: xs))
    (last : f (a :: xs).dropLast = expand c (a :: xs).dropLast)
    (first : f xs = expand c xs)
    (middle : f xs.dropLast = expand c xs.dropLast) :
    coefficient f (a :: xs) = c (a :: xs) := by
  change f (a :: xs) - f (a :: xs).dropLast - (f xs - f xs.dropLast) = _
  rw [full, last, first, middle]
  exact recover c a xs

-- Deleting either end preserves contiguity. The same text can occur
-- at several positions.
inductive Slice : List α → List α → Prop where
  | whole (w : List α) : Slice w w
  | left {s w : List α} : Slice s w.tail → Slice s w
  | right {s w : List α} : Slice s w.dropLast → Slice s w

private theorem drop_le (w : List α) : w.dropLast.length ≤ w.length := by
  cases w with
  | nil => exact Nat.le_refl 0
  | cons a xs =>
    rw [drop_length]
    exact Nat.le.step (Nat.le_refl _)

private theorem cancel_sub {x y z : Int} (h : x - z = y - z) : x = y := by
  rw [← restore x z, h, restore]

-- If any predictor misses on w, a nonempty contiguous piece has the wrong
-- coefficient. Shorten while a trimmed reading still disagrees. Otherwise
-- the difference must come from the full word's own coefficient.
theorem localize (f g : Reading α) (empty : f [] = g []) (w : List α) (miss : f w ≠ g w) :
    ∃ a xs, Slice (a :: xs) w ∧ coefficient f (a :: xs) ≠ coefficient g (a :: xs) := by
  revert miss
  refine byLength (fun t => f t ≠ g t →
    ∃ a xs, Slice (a :: xs) t ∧ coefficient f (a :: xs) ≠ coefficient g (a :: xs)) ?_ w
  intro t ih mismatch
  cases t with
  | nil => exact False.elim (mismatch empty)
  | cons a xs =>
    have shorter : xs.length < (a :: xs).length := Nat.lt_succ_self _
    by_cases last : f (a :: xs).dropLast = g (a :: xs).dropLast
    · by_cases first : f xs = g xs
      · by_cases middle : f xs.dropLast = g xs.dropLast
        · refine ⟨a, xs, .whole _, ?_⟩
          intro same
          change f (a :: xs) - f (a :: xs).dropLast - (f xs - f xs.dropLast) =
            g (a :: xs) - g (a :: xs).dropLast - (g xs - g xs.dropLast) at same
          rw [last, first, middle] at same
          exact mismatch (cancel_sub (cancel_sub same))
        · obtain ⟨b, ys, hs, hc⟩ := ih _ (Nat.lt_of_le_of_lt (drop_le xs) shorter) middle
          exact ⟨b, ys, .left (.right hs), hc⟩
      · obtain ⟨b, ys, hs, hc⟩ := ih xs shorter first
        exact ⟨b, ys, .left hs, hc⟩
    · obtain ⟨b, ys, hs, hc⟩ := ih _ (drop_lt a xs) last
      exact ⟨b, ys, .right hs, hc⟩

-- Comparing to a current table gives a coefficient to add or correct.
theorem repair (f c : Reading α) (empty : f [] = 0) (w : List α) (miss : f w ≠ expand c w) :
    ∃ a xs, Slice (a :: xs) w ∧ coefficient f (a :: xs) ≠ c (a :: xs) := by
  obtain ⟨a, xs, hs, hc⟩ := localize f (expand c) empty w miss
  rw [recover] at hc
  exact ⟨a, xs, hs, hc⟩

-- A residual can be invisible on every trace through length n.
-- At n+1 it requires a new nonzero coefficient.
theorem hidden (a : α) (xs : List α) :
    ∃ r : Reading α, (∀ w : List α, w.length ≤ xs.length → r w = 0) ∧
      coefficient r (a :: xs) = 1 := by
  let r := fun w : List α => if w.length ≤ xs.length then (0 : Int) else 1
  have silent (w : List α) (h : w.length ≤ xs.length) : r w = 0 := if_pos h
  have jump : r (a :: xs) = 1 := if_neg (Nat.not_le_of_lt (Nat.lt_succ_self _))
  refine ⟨r, silent, ?_⟩
  change r (a :: xs) - r (a :: xs).dropLast - (r xs - r xs.dropLast) = 1
  have last : (a :: xs).dropLast.length ≤ xs.length := Nat.le_of_eq (drop_length a xs)
  rw [jump, silent _ last, silent xs (Nat.le_refl _), silent _ (drop_le xs)]
  rfl

#print axioms reconstruct
#print axioms recover
#print axioms forced
#print axioms localize
#print axioms repair
#print axioms hidden

end Expansion
