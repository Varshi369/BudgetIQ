import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { apiPost, errorMessage } from "@/lib/api";
import type { Project } from "@/lib/types";
import ProjectForm, { type ProjectFormValues } from "@/components/ProjectForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function ProjectCreate() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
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
