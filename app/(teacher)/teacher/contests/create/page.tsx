"use client";

import { AIGeneratePanel } from "@/components/cards/AIGenaratePanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ContestForm, contestSchema } from "@/features/schemas/contestSchema";
import { apiClient } from "@/lib/api/api-client";
import { apiEndpoints } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils";
import { ApiResponse, PageResultRequest } from "@/types/common";
import { CreateContestRequest } from "@/types/contests";
import type { CurriculumRequest } from "@/types/curriculum";
import type { ProblemRequest } from "@/types/problems";
import type { TeamRequest } from "@/types/team";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckSquare,
  ChevronLeft,
  Loader2,
  Square,
  Trophy,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function CreateContestPage() {
  const router = useRouter();
  const [curricula, setCurricula] = useState<CurriculumRequest[]>([]);
  const [teams, setTeams] = useState<TeamRequest[]>([]);
  const [availableProblems, setAvailableProblems] = useState<ProblemRequest[]>(
    []
  );
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [problemIds, setProblemIds] = useState<string[]>([]);

  const now = new Date();
  const defaultStart = toLocalDateTimeInput(
    new Date(now.getTime() + 60 * 60 * 1000)
  );
  const defaultEnd = toLocalDateTimeInput(
    new Date(now.getTime() + 2 * 60 * 60 * 1000)
  );

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ContestForm>({
    resolver: zodResolver(contestSchema),
    defaultValues: {
      contestType: "Global",
      durationMinutes: 30,
      curriculumId: "",
      teamId: "",
      startAt: defaultStart,
      endAt: defaultEnd,
    },
  });

  const contestType = watch("contestType");
  const selectedCurriculumId = watch("curriculumId");

  const loadMetadata = async () => {
    try {
      const [currRes, teamsRes, problemsRes] = await Promise.all([
        apiClient<ApiResponse<CurriculumRequest[]>>(
          apiEndpoints.curriculumns.getAll
        ),
        apiClient<ApiResponse<TeamRequest[]>>(apiEndpoints.teams.teacher).catch(
          () => ({ success: false, message: "", data: [], errors: [] })
        ),
        apiClient<
          ApiResponse<ProblemRequest[] | PageResultRequest<ProblemRequest>>
        >(apiEndpoints.problems.teacher).catch(() => ({
          success: false,
          message: "",
          data: [],
          errors: [],
        })),
      ]);

      if (currRes.success && currRes.data) {
        setCurricula(currRes.data);
        if (currRes.data.length > 0) {
          setValue("curriculumId", currRes.data[0].id);
        }
      }
      if (teamsRes.success && teamsRes.data) {
        setTeams(teamsRes.data);
        if (teamsRes.data.length > 0) {
          setValue("teamId", teamsRes.data[0].id);
        }
      }
      if (problemsRes.success && problemsRes.data) {
        const items = Array.isArray(problemsRes.data)
          ? problemsRes.data
          : problemsRes.data.items ?? [];
        setAvailableProblems(items);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load form options.";
      toast.error(message);
    } finally {
      setLoadingMeta(false);
    }
  };

  useEffect(() => {
    loadMetadata();
  }, []);

  const toggleProblem = (id: string) => {
    setProblemIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleAIProblems = async (ids: string[]) => {
    setProblemIds((prev) => {
      const existing = new Set(prev);
      return [...prev, ...ids.filter((id) => !existing.has(id))];
    });
    // Refresh problem bank so newly generated questions also appear in the list
    try {
      const res = await apiClient<
        ApiResponse<ProblemRequest[] | PageResultRequest<ProblemRequest>>
      >(apiEndpoints.problems.teacher);
      if (res.success && res.data) {
        const items = Array.isArray(res.data)
          ? res.data
          : res.data.items ?? [];
        setAvailableProblems(items);
      }
    } catch {
      // Non-critical refresh
    }
  };

  const onSubmit = async (data: ContestForm) => {
    if (problemIds.length === 0) {
      toast.warning(
        "Add at least one problem (select from your Problem Bank or generate with AI)."
      );
      return;
    }
    if (data.contestType === "Local" && !data.teamId) {
      toast.warning("Please select a team for a Local contest.");
      return;
    }
    const startDate = new Date(data.startAt);
    const endDate = new Date(data.endAt);
    if (startDate <= new Date()) {
      toast.warning("Start time must be in the future.");
      return;
    }
    if (endDate <= startDate) {
      toast.warning("End time must be after start time.");
      return;
    }

    try {
      const payload: CreateContestRequest = {
        title: data.title,
        description: data.description,
        curriculumId: data.curriculumId,
        contestType: data.contestType,
        teamId: data.contestType === "Local" ? data.teamId : undefined,
        startAt: startDate,
        endAt: endDate,
        durationMinutes: data.durationMinutes,
        problemIds,
      };
      const res = await apiClient<ApiResponse<{ id: string }>>(
        apiEndpoints.contests.create,
        { method: "POST", body: JSON.stringify(payload) }
      );
      if (res.success) {
        toast.success("Contest created!");
        router.push("/teacher/contests");
      } else {
        toast.error(res.message || "Failed to create contest.");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Something went wrong.";
      toast.error(message);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.push("/teacher/contests")}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-bold">Create Contest</h1>
          <p className="text-sm text-muted-foreground">
            Configure the contest and add problems from your bank or generate them with AI.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Trophy className="w-4 h-4 text-primary" />
            Contest Details
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="title">Contest Title</Label>
            <Input
              id="title"
              placeholder="e.g. Grammar Challenge — Week 3"
              {...register("title")}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <textarea
              id="description"
              rows={3}
              placeholder="Describe what this contest covers..."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
              {...register("description")}
            />
            {errors.description && (
              <p className="text-xs text-destructive">
                {errors.description.message}
              </p>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="curriculumId">Curriculum</Label>
              <select
                id="curriculumId"
                disabled={loadingMeta}
                {...register("curriculumId")}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                {curricula.length === 0 ? (
                  <option value="">
                    {loadingMeta ? "Loading..." : "No curricula available"}
                  </option>
                ) : (
                  curricula.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
              {errors.curriculumId && (
                <p className="text-xs text-destructive">
                  {errors.curriculumId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Contest Type</Label>
              <div className="flex gap-2">
                {(["Global", "Local"] as const).map((type) => (
                  <label
                    key={type}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border cursor-pointer text-sm font-medium transition-colors",
                      contestType === type
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:border-primary/50"
                    )}
                  >
                    <input
                      type="radio"
                      value={type}
                      {...register("contestType")}
                      className="hidden"
                    />
                    {type}
                  </label>
                ))}
              </div>
            </div>
          </div>

          {contestType === "Local" && (
            <div className="space-y-1.5">
              <Label htmlFor="teamId">Team / Classroom (for Local contest)</Label>
              <select
                id="teamId"
                {...register("teamId")}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                {teams.length === 0 ? (
                  <option value="">
                    No teams yet — create one under Students first
                  </option>
                ) : (
                  teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.memberCount} students)
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="startAt">Start Date & Time</Label>
              <Input
                id="startAt"
                type="datetime-local"
                {...register("startAt")}
              />
              {errors.startAt && (
                <p className="text-xs text-destructive">
                  {errors.startAt.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="endAt">End Date & Time</Label>
              <Input
                id="endAt"
                type="datetime-local"
                {...register("endAt")}
              />
              {errors.endAt && (
                <p className="text-xs text-destructive">
                  {errors.endAt.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="durationMinutes">Duration (minutes)</Label>
              <Input
                id="durationMinutes"
                type="number"
                min={10}
                max={300}
                {...register("durationMinutes", { valueAsNumber: true })}
              />
              {errors.durationMinutes && (
                <p className="text-xs text-destructive">
                  {errors.durationMinutes.message}
                </p>
              )}
            </div>
          </div>
        </div>

        <AIGeneratePanel
          onAddProblems={handleAIProblems}
          defaultCurriculumId={selectedCurriculumId}
        />

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">
              Select Problems ({problemIds.length} selected)
            </span>
            {problemIds.length > 0 && (
              <button
                type="button"
                onClick={() => setProblemIds([])}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Clear selection
              </button>
            )}
          </div>

          {loadingMeta ? (
            <p className="text-xs text-muted-foreground">
              Loading your problem bank...
            </p>
          ) : availableProblems.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No saved problems yet. Use the AI Question Generator above (with
              &ldquo;Save generated questions to database&rdquo; checked) to
              generate and automatically add problems.
            </p>
          ) : (
            <div className="max-h-60 overflow-y-auto divide-y divide-border rounded-lg border border-border">
              {availableProblems.map((p) => {
                const selected = problemIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleProblem(p.id)}
                    className={cn(
                      "w-full text-left px-3 py-2.5 flex items-start gap-2.5 text-xs transition-colors",
                      selected ? "bg-primary/10" : "hover:bg-muted/40"
                    )}
                  >
                    {selected ? (
                      <CheckSquare className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-medium line-clamp-1">
                        {p.questionText}
                      </p>
                      <p className="text-muted-foreground mt-0.5">
                        {p.topic} · {p.problemType} · {p.difficulty}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => router.push("/teacher/contests")}
          >
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={isSubmitting}>
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating...
              </span>
            ) : (
              "Create Contest"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
