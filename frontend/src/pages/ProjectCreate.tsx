import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, FolderKanban } from "lucide-react";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { canCreateProject } from "@/lib/roles";
import type { Member, Project } from "@/lib/types";
import EmptyState from "@/components/EmptyState";
import ProjectForm, { type ProjectFormValues } from "@/components/ProjectForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function ProjectCreate() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    staleTime: 60_000,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: (values: ProjectFormValues) => apiPost<Project>("/projects", values),
    onSuccess: (project) => {
      toast.success("Project created");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      navigate(`/projects/${project.id}`);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (member && !canCreateProject(member.role)) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="Read-only project access"
        description="Your current role cannot create new projects. Contact an admin if you need Project Manager or Financial Leader access."
        action={
          <Button render={<Link to="/projects" />} variant="outline" size="sm">
            Back to projects
          </Button>
        }
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <Button variant="ghost" size="sm" render={<Link to="/projects" />} data-testid="back-to-projects-btn">
          <ArrowLeft className="h-4 w-4" /> Back to projects
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Create a new project</CardTitle>
          <CardDescription>
            Set the allocated budget, schedule and initial completion. You can update everything later — forecasts and
            risk classification adjust automatically as expenses are recorded.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProjectForm
            initial={{
              name: "",
              description: "",
              client_name: "",
              budget: 0,
              start_date: "",
              end_date: "",
              completion: 0,
              status: "planning",
            }}
            submitting={mutation.isPending}
            submitLabel="Create project"
            testIdPrefix="create-project"
            onSubmit={(values) => mutation.mutate(values)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
