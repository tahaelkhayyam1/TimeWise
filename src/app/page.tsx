
"use client";

import { useState, useMemo, useEffect } from "react";
import { format, formatDuration, intervalToDuration } from "date-fns";
import { Clock, LogIn, LogOut, Trash2, FileDown, Printer, Briefcase } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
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
import { useToast } from "@/hooks/use-toast";

type TimeEntry = {
  id: string;
  start: Date;
  end: Date;
  duration: number; // in hours
};

export default function Home() {
  const { toast } = useToast();
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [standardDayHours, setStandardDayHours] = useState(8);
  const [checkInTime, setCheckInTime] = useState<Date | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());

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
      const savedCheckInTime = localStorage.getItem("work-hours-check-in");
      if (savedCheckInTime) {
        setCheckInTime(new Date(savedCheckInTime));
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
  
  useEffect(() => {
    try {
      if (checkInTime) {
        localStorage.setItem("work-hours-check-in", checkInTime.toISOString());
      } else {
        localStorage.removeItem("work-hours-check-in");
      }
    } catch (error) {
      console.error("Failed to save check-in time to local storage", error);
    }
  }, [checkInTime]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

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

  const handleCheckIn = () => {
    const now = new Date();
    setCheckInTime(now);
    toast({
      title: "Checked In",
      description: `Your work session started at ${format(now, "HH:mm")}.`,
    });
  };

  const handleCheckOut = () => {
    if (!checkInTime) return;

    const endTime = new Date();
    const duration = (endTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60);

    const newEntry: TimeEntry = {
      id: crypto.randomUUID(),
      start: checkInTime,
      end: endTime,
      duration,
    };

    setEntries((prev) => [...prev, newEntry].sort((a,b) => b.start.getTime() - a.start.getTime()));
    setCheckInTime(null);
    toast({
      title: "Checked Out",
      description: "Your work hours have been logged successfully.",
    });
  };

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
                    <Clock /> Time Tracker
                  </CardTitle>
                  <CardDescription>
                    {checkInTime ? "You are currently checked in." : "Click Check In to start your session."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center gap-4">
                  <div className="text-5xl font-bold font-mono">
                    {format(currentTime, "HH:mm:ss")}
                  </div>
                  {checkInTime ? (
                    <Button onClick={handleCheckOut} className="w-full" size="lg" variant="destructive">
                      <LogOut className="mr-2 h-4 w-4" /> Check Out
                    </Button>
                  ) : (
                    <Button onClick={handleCheckIn} className="w-full" size="lg">
                      <LogIn className="mr-2 h-4 w-4" /> Check In
                    </Button>
                  )}
                  {checkInTime && (
                     <p className="text-sm text-muted-foreground">
                       Checked in at: {format(checkInTime, "HH:mm")}
                     </p>
                  )}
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

    