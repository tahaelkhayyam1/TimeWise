"use client";

import { useState, useMemo, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format, formatDuration, intervalToDuration } from "date-fns";
import { Clock, Plus, Trash2, FileDown, Printer, Briefcase } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";

type TimeEntry = {
  id: string;
  start: Date;
  end: Date;
  duration: number; // in hours
};

const timeEntrySchema = z
  .object({
    start: z.string().min(1, { message: "Start time is required." }),
    end: z.string().min(1, { message: "End time is required." }),
  })
  .refine(
    (data) => {
      const start = new Date(data.start);
      const end = new Date(data.end);
      return start < end;
    },
    {
      message: "End time must be after start time.",
      path: ["end"],
    }
  );

export default function Home() {
  const { toast } = useToast();
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [standardDayHours, setStandardDayHours] = useState(8);

  const form = useForm<z.infer<typeof timeEntrySchema>>({
    resolver: zodResolver(timeEntrySchema),
    defaultValues: {
      start: "",
      end: "",
    },
  });

  useEffect(() => {
    try {
      const savedEntries = localStorage.getItem("work-hours-entries");
      if (savedEntries) {
        const parsed = JSON.parse(savedEntries) as { id: string, start: string, end: string, duration: number }[];
        setEntries(parsed.map(e => ({ ...e, start: new Date(e.start), end: new Date(e.end) })));
      }
      const savedStandardHours = localStorage.getItem("work-hours-standard");
      if (savedStandardHours) {
        setStandardDayHours(parseFloat(savedStandardHours));
      }
    } catch (error) {
      console.error("Failed to load data from local storage", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Could not load saved data.",
      });
    }
  }, [toast]);

  useEffect(() => {
    try {
      localStorage.setItem("work-hours-entries", JSON.stringify(entries));
    } catch (error) {
       console.error("Failed to save entries to local storage", error);
    }
  }, [entries]);

  useEffect(() => {
    try {
      localStorage.setItem("work-hours-standard", standardDayHours.toString());
    } catch (error) {
      console.error("Failed to save standard hours to local storage", error);
    }
  }, [standardDayHours]);

  const { totalHours, totalOvertime } = useMemo(() => {
    const total = entries.reduce((acc, entry) => acc + entry.duration, 0);

    const entriesByDay = entries.reduce((acc, entry) => {
      const day = format(entry.start, "yyyy-MM-dd");
      if (!acc[day]) {
        acc[day] = [];
      }
      acc[day].push(entry);
      return acc;
    }, {} as Record<string, TimeEntry[]>);

    const overtime = Object.values(entriesByDay)
      .map((dayEntries) => {
        const totalDayHours = dayEntries.reduce((sum, entry) => sum + entry.duration, 0);
        return Math.max(0, totalDayHours - standardDayHours);
      })
      .reduce((sum, ot) => sum + ot, 0);

    return { totalHours: total, totalOvertime: overtime };
  }, [entries, standardDayHours]);

  function onSubmit(values: z.infer<typeof timeEntrySchema>) {
    const start = new Date(values.start);
    const end = new Date(values.end);
    const duration = (end.getTime() - start.getTime()) / (1000 * 60 * 60);

    const newEntry: TimeEntry = {
      id: crypto.randomUUID(),
      start,
      end,
      duration,
    };

    setEntries((prev) => [...prev, newEntry].sort((a,b) => b.start.getTime() - a.start.getTime()));
    form.reset({ start: "", end: "" });
    toast({
      title: "Entry Added",
      description: "Your work hours have been logged successfully.",
    });
  }

  const deleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((entry) => entry.id !== id));
    toast({
      variant: "destructive",
      title: "Entry Removed",
      description: "The selected work hour entry has been deleted.",
    });
  };

  const handleExportCSV = () => {
    const headers = ["Start Time", "End Time", "Duration (Formatted)"];
    const rows = entries.map((e) => {
      const durationFormatted = formatDuration(
        intervalToDuration({ start: e.start, end: e.end })
      );
      return [
        format(e.start, "yyyy-MM-dd HH:mm"),
        format(e.end, "yyyy-MM-dd HH:mm"),
        `"${durationFormatted}"`,
      ].join(",");
    });

    const csvContent =
      "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "work_hours_report.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  const handlePrint = () => {
    window.print();
  };

  const formatHours = (hours: number) => {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}h ${m}m`;
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="container mx-auto p-4 sm:p-6 md:p-8">
        <header className="flex items-center gap-4 mb-8">
          <Clock className="w-10 h-10 text-primary" />
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
            Work Hours Calculator
          </h1>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1">
            <div className="lg:sticky lg:top-8">
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus /> Log Work Hours
                </CardTitle>
                <CardDescription>
                  Enter your start and end times to add a new entry.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...form}>
                  <form
                    onSubmit={form.handleSubmit(onSubmit)}
                    className="space-y-6"
                  >
                    <FormField
                      control={form.control}
                      name="start"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Start Time</FormLabel>
                          <FormControl>
                            <Input type="datetime-local" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="end"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>End Time</FormLabel>
                          <FormControl>
                            <Input type="datetime-local" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button type="submit" className="w-full" size="lg">
                      <Plus className="mr-2 h-4 w-4" /> Add Entry
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
            </div>
          </div>
          <div className="lg:col-span-2 space-y-8" id="print-area">
            <h2 className="text-2xl font-bold hidden print-title">Work Hours Report</h2>

            <Card className="shadow-lg card-to-print">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Briefcase /> Work Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="flex flex-col items-center justify-center p-4 bg-secondary rounded-lg">
                  <CardDescription>Total Hours</CardDescription>
                  <p className="text-3xl font-bold text-primary">
                    {formatHours(totalHours)}
                  </p>
                </div>
                <div className="flex flex-col items-center justify-center p-4 bg-secondary rounded-lg">
                  <CardDescription>Overtime</CardDescription>
                  <p className="text-3xl font-bold text-accent">
                    {formatHours(totalOvertime)}
                  </p>
                </div>
                <div className="flex flex-col items-center justify-center p-4 bg-secondary rounded-lg no-print">
                  <label htmlFor="standardDay" className="text-sm text-muted-foreground mb-2">
                    Standard Daily Hours
                  </label>
                  <Input
                    id="standardDay"
                    type="number"
                    value={standardDayHours}
                    onChange={(e) =>
                      setStandardDayHours(parseFloat(e.target.value) || 0)
                    }
                    className="w-24 text-center text-lg font-bold"
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-lg card-to-print">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Logged Entries</CardTitle>
                  <CardDescription>
                    A list of all your logged work sessions.
                  </CardDescription>
                </div>
                <div className="flex gap-2 no-print">
                  <Button variant="outline" size="sm" onClick={handleExportCSV}>
                    <FileDown className="mr-2 h-4 w-4" />
                    Export CSV
                  </Button>
                  <Button variant="outline" size="sm" onClick={handlePrint}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Start Time</TableHead>
                        <TableHead>End Time</TableHead>
                        <TableHead>Duration</TableHead>
                        <TableHead className="text-right no-print">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entries.length > 0 ? (
                        entries.map((entry) => (
                          <TableRow key={entry.id}>
                            <TableCell>{format(entry.start, "MMM d, yyyy HH:mm")}</TableCell>
                            <TableCell>{format(entry.end, "MMM d, yyyy HH:mm")}</TableCell>
                            <TableCell>
                              {formatHours(entry.duration)}
                            </TableCell>
                            <TableCell className="text-right no-print">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => deleteEntry(entry.id)}
                                aria-label="Delete entry"
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center h-24">
                            No entries logged yet.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
