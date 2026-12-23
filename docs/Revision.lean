-- Lean 4.24 core. Deterministic predictors and exact readings only.
-- The finite list models a fixed family between expansions. Reliability is
-- an assumption. This does not verify the JS search or the instrument.
namespace Revision

variable {Trace Output : Type} [DecidableEq Output]

-- Keep every predictor agreeing with the accepted reading, including ties.
def accept (x : Trace) (y : Output) :
    List (Trace → Output) → List (Trace → Output)
  | [] => []
  | f :: fs => if f x = y then f :: accept x y fs else accept x y fs

-- A failed or unavailable control contributes no accepted reading.
def update (fs : List (Trace → Output)) (x : Trace) :
    Option Output → List (Trace → Output)
  | none => fs
  | some y => accept x y fs

theorem ignored_unchanged (fs : List (Trace → Output)) (x : Trace) :
    update fs x none = fs := rfl

theorem accepted_preserves {truth : Trace → Output} {fs : List (Trace → Output)}
    {x : Trace} {y : Output} (present : truth ∈ fs) (reliable : truth x = y) :
    truth ∈ update fs x (some y) := by
  change truth ∈ accept x y fs
  induction fs with
  | nil => cases present
  | cons f fs ih =>
    rw [accept]
    cases present with
    | head =>
      rw [if_pos reliable]
      exact .head _
    | tail _ ht =>
      by_cases keep : f x = y
      · rw [if_pos keep]
        exact .tail f (ih ht)
      · rw [if_neg keep]
        exact ih ht

def replay (fs : List (Trace → Output)) :
    List (Trace × Option Output) → List (Trace → Output)
  | [] => fs
  | (x, reading) :: rest => replay (update fs x reading) rest

-- Identification from a singleton is conditional on both hypotheses below.
-- The list of probes may include any number of ignored controls.
theorem singleton_identifies {truth candidate : Trace → Output} {fs : List (Trace → Output)}
    {log : List (Trace × Option Output)} (present : truth ∈ fs)
    (reliable : ∀ x y, (x, some y) ∈ log → truth x = y)
    (only : replay fs log = [candidate]) : truth = candidate := by
  induction log generalizing fs with
  | nil =>
    change fs = [candidate] at only
    rw [only] at present
    cases present with
    | head => rfl
    | tail _ h => cases h
  | cons event rest ih =>
    obtain ⟨x, reading⟩ := event
    rw [replay] at only
    refine ih ?_ (fun t y h => reliable t y (.tail _ h)) only
    cases reading with
    | none => exact present
    | some y => exact accepted_preserves present (reliable x y (.head _))

private theorem bounded (fs : List (Trace → Output)) (x : Trace) (y : Output) :
    (accept x y fs).length ≤ fs.length := by
  induction fs with
  | nil => exact Nat.le_refl _
  | cons f fs ih =>
    rw [accept]
    by_cases keep : f x = y
    · rw [if_pos keep]
      exact Nat.succ_le_succ ih
    · rw [if_neg keep]
      exact Nat.le.step ih

private theorem mismatch {f : Trace → Output} {fs : List (Trace → Output)}
    {x : Trace} {y : Output} (present : f ∈ fs) (miss : f x ≠ y) :
    (accept x y fs).length < fs.length := by
  induction fs with
  | nil => cases present
  | cons g gs ih =>
    rw [accept]
    by_cases keep : g x = y
    · rw [if_pos keep]
      cases present with
      | head => exact False.elim (miss keep)
      | tail _ ht => exact Nat.succ_lt_succ (ih ht)
    · rw [if_neg keep]
      exact Nat.lt_succ_of_le (bounded gs x y)

-- Even an unreliable reading removes at least one rival when predictions
-- differ. Only accepted_preserves tells us a true predictor remains.
theorem distinguishing_shrinks {f g : Trace → Output} {fs : List (Trace → Output)}
    {x : Trace} (hf : f ∈ fs) (hg : g ∈ fs) (split : f x ≠ g x) (y : Output) :
    (update fs x (some y)).length < fs.length := by
  by_cases hit : f x = y
  · exact mismatch hg (fun h => split (hit.trans h.symm))
  · exact mismatch hf hit

-- An omitted nonnegative count can hide throughout discovery and again
-- on a retest. This holds even when the retest is a fresh trace.
theorem omitted_term (base extra : Trace → Nat) (seen : List Trace) (retest witness : Trace)
    (hidden : ∀ t ∈ seen, extra t = 0) (blind : extra retest = 0)
    (visible : extra witness ≠ 0) :
    let rival := fun t => base t + extra t
    (∀ t ∈ retest :: seen, base t = rival t) ∧ base witness ≠ rival witness := by
  constructor
  · intro t ht
    have zero : extra t = 0 := by
      cases ht with
      | head => exact blind
      | tail _ h => exact hidden t h
    exact (congrArg (Nat.add (base t)) zero).symm
  · exact Nat.ne_of_lt (Nat.lt_add_of_pos_right (Nat.pos_of_ne_zero visible))

-- The matched pair from evals/discovery/blind-pairs.md. Advance one
-- position per step so overlapping occurrences of AAAA count separately.
inductive Letter where
  | A | B

open Letter

def countA : List Letter → Nat
  | [] => 0
  | A :: xs => (countA xs).succ
  | B :: xs => countA xs

def countAAAA : List Letter → Nat
  | [] => 0
  | c :: xs => match c, xs with
    | A, A :: A :: A :: _ => (countAAAA xs).succ
    | _, _ => countAAAA xs

def expanded (t : List Letter) := countA t + countAAAA t

-- Compare counts of A and A+B (length). Adding A+AAAA to this toy
-- family changes the same two accepted agreements from unique to tied.
theorem missed_quadruple :
    let first := [A, A, A, B, B, A, B, B]
    let second := [A, A, B, A, A, B, B, B]
    let probe := [A, A, A, A, A, A, A, A]
    let log := [(first, some 4), (second, some 4)]
    let narrow := replay [countA, List.length] log
    let wider := replay [countA, List.length, expanded] log
    narrow = [countA] ∧ wider = [countA, expanded] ∧
      countA probe = 8 ∧ expanded probe = 13 ∧
      update narrow probe (some 13) = [] ∧
      update wider probe (some 13) = [expanded] := by
  exact ⟨rfl, rfl, rfl, rfl, rfl, rfl⟩

#print axioms ignored_unchanged
#print axioms accepted_preserves
#print axioms singleton_identifies
#print axioms distinguishing_shrinks
#print axioms omitted_term
#print axioms missed_quadruple

end Revision
