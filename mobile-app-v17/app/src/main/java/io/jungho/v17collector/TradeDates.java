package io.jungho.v17collector;
import java.time.*;
import java.time.format.DateTimeFormatter;
final class TradeDates {
 static final ZoneId KST=ZoneId.of("Asia/Seoul");
 static final DateTimeFormatter FORMAT=DateTimeFormatter.BASIC_ISO_DATE;
 static boolean weekday(LocalDate d){return d.getDayOfWeek()!=DayOfWeek.SATURDAY&&d.getDayOfWeek()!=DayOfWeek.SUNDAY;}
 static String previousWeekday(LocalDate today){LocalDate d=today.minusDays(1);while(!weekday(d))d=d.minusDays(1);return d.format(FORMAT);}
 static boolean valid(String s,LocalDate today){try{if(!s.matches("[0-9]{8}"))return false;LocalDate d=LocalDate.parse(s,FORMAT);return weekday(d)&&d.isBefore(today)&&!d.isBefore(LocalDate.of(2000,1,1));}catch(Exception e){return false;}}
 // A server-selected date can equal today only for the explicitly authorized same-day kind.
 static boolean validPlan(String date,String kind,LocalDate today){
  if("historical".equals(kind))return valid(date,today);
  return "same_day".equals(kind)&&weekday(today)&&today.format(FORMAT).equals(date);
 }
}
