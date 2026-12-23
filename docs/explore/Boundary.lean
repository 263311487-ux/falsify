-- Lean 4.24 core. The input contains only observations accepted for this run.
namespace Boundary

-- A deterministic verdict sees only the record. Equal records force equal answers.
theorem noPerfectVerdict {World Record : Type} (view : World → Record)
    (fact : World → Bool) (a b : World) (same : view a = view b)
    (different : fact a ≠ fact b) (answer : Record → Bool) :
    ¬ (answer (view a) = fact a ∧ answer (view b) = fact b) := by
  intro both
  exact different (both.1.symm.trans ((congrArg answer same).trans both.2))

-- The same display and silence, with actual temperatures 79°C and 81°C.
theorem silentAlarm (answer : Nat × Bool → Bool) :
    ¬ (answer (79, false) = false ∧ answer (79, false) = true) :=
  noPerfectVerdict (fun _ : Nat => (79, false)) (fun t => decide (80 ≤ t))
    79 81 rfl (by decide) answer

variable {Hyp Obs Source : Type}

-- Membership after one filter. A direct induction keeps the proof axiom-free.
private theorem kept {α : Type} (p : α → Bool) (xs : List α) (x : α) :
    x ∈ xs.filter p ↔ x ∈ xs ∧ p x = true := by
  induction xs with
  | nil => exact ⟨(fun h => nomatch h), fun h => h.1⟩
  | cons a xs ih =>
    cases ha : p a with
    | true =>
      rw [List.filter_cons_of_pos ha]
      constructor
      · intro m
        cases m with
        | head => exact ⟨.head _, ha⟩
        | tail _ rest =>
          obtain ⟨mem, ok⟩ := ih.mp rest
          exact ⟨.tail _ mem, ok⟩
      · rintro ⟨m, ok⟩
        cases m with
        | head => exact .head _
        | tail _ rest => exact .tail _ (ih.mpr ⟨rest, ok⟩)
    | false =>
      rw [List.filter_cons_of_neg (p := p) (a := a) (fun ok => Bool.noConfusion (ha.symm.trans ok))]
      constructor
      · intro m
        obtain ⟨mem, ok⟩ := ih.mp m
        exact ⟨.tail _ mem, ok⟩
      · rintro ⟨m, ok⟩
        cases m with
        | head => exact Bool.noConfusion (ha.symm.trans ok)
        | tail _ rest => exact ih.mpr ⟨rest, ok⟩

-- Apply one filter per accepted observation, in order.
def survivors (fits : Hyp → Obs → Bool) (hs : List Hyp) : List Obs → List Hyp
  | [] => hs
  | o :: os => survivors fits (hs.filter (fun h => fits h o)) os

theorem survivesIff (fits : Hyp → Obs → Bool) (hs : List Hyp)
    (os : List Obs) (h : Hyp) :
    h ∈ survivors fits hs os ↔ h ∈ hs ∧ ∀ o ∈ os, fits h o = true := by
  induction os generalizing hs with
  | nil => exact ⟨fun m => ⟨m, fun _ x => nomatch x⟩, fun m => m.1⟩
  | cons o os ih =>
    constructor
    · intro m
      obtain ⟨first, rest⟩ := (ih (hs.filter (fun h => fits h o))).mp m
      obtain ⟨listed, ok⟩ := (kept _ _ _).mp first
      refine ⟨listed, ?_⟩
      intro a mem
      cases mem with
      | head => exact ok
      | tail _ tailMem => exact rest a tailMem
    · rintro ⟨listed, ok⟩
      exact (ih (hs.filter (fun h => fits h o))).mpr
        ⟨(kept _ _ _).mpr ⟨listed, ok o (.head _)⟩, fun a mem => ok a (.tail _ mem)⟩

theorem retains (fits : Hyp → Obs → Bool) (hs : List Hyp) (os : List Obs)
    (h : Hyp) (listed : h ∈ hs) (compatible : ∀ o ∈ os, fits h o = true) :
    h ∈ survivors fits hs os :=
  (survivesIff fits hs os h).mpr ⟨listed, compatible⟩

theorem withdrawSource [DecidableEq Source] (source : Obs → Source) (bad : Source)
    (fits : Hyp → Obs → Bool) (hs : List Hyp) (os : List Obs) (h : Hyp)
    (before : h ∈ survivors fits hs os) :
    h ∈ survivors fits hs (os.filter (fun o => decide (source o ≠ bad))) := by
  obtain ⟨listed, compatible⟩ := (survivesIff fits hs os h).mp before
  apply retains fits hs _ h listed
  exact fun o mem => compatible o ((kept _ _ _).mp mem).1

#print axioms noPerfectVerdict
#print axioms silentAlarm
#print axioms survivesIff
#print axioms retains
#print axioms withdrawSource

end Boundary
