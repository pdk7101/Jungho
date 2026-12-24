package io.jungho.v17collector;
import java.time.*;
import java.time.format.DateTimeFormatter;
final class TradeDates {
 static final ZoneId KST=ZoneId.of("Asia/Seoul");
 static final DateTimeFormatter FORMAT=DateTimeFormatter.BASIC_ISO_DATE;
 static boolean weekday(LocalDate d){return d.getDayOfWeek()!=DayOfWeek.SATURDAY&&d.getDayOfWeek()!=DayOfWeek.SUNDAY;}
 static String previousWeekday(LocalDate today){LocalDate d=today.minusDays(1);while(!weekday(d))d=d.minusDays(1);return d.format(FORMAT);}
 static String candidate(ZonedDateTime now){LocalDate d=now.withZoneSameInstant(KST).toLocalDate();return weekday(d)&&!now.withZoneSameInstant(KST).toLocalTime().isBefore(LocalTime.of(18,0))?d.format(FORMAT):previousWeekday(d);}
 static boolean validCandidate(String s,ZonedDateTime now){ZonedDateTime k=now.withZoneSameInstant(KST);return valid(s,k.toLocalDate())||(s.equals(candidate(k))&&s.equals(k.toLocalDate().format(FORMAT)));}
 static boolean valid(String s,LocalDate today){try{if(!s.matches("[0-9]{8}"))return false;LocalDate d=LocalDate.parse(s,FORMAT);return weekday(d)&&d.isBefore(today)&&!d.isBefore(LocalDate.of(2000,1,1));}catch(Exception e){return false;}}
}
